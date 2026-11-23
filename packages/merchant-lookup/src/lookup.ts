import { commonsLogoLookup } from './logos';
import { cityDepartement } from './places';
import { nameSimilarity, normalizeText, titleCase } from './text';

/** Bump when providers return new fields, so cached results get refreshed. */
export const LOOKUP_VERSION = 3;

/** Cached online identification of a merchant. */
export interface MerchantLookup {
  query: string;
  city?: string;
  status: 'found' | 'not-found' | 'error';
  name?: string;
  domain?: string;
  /** Logo image URL found online (e.g. Wikidata/Commons). */
  logo?: string;
  /** French NAF/APE activity code. */
  naf?: string;
  siren?: string;
  sources: string[];
  fetchedAt: string;
  version?: number;
}

export interface LookupQuery {
  merchantKey: string;
  /** Cleaned merchant label, never amounts or personal transfer names. */
  text: string;
  city?: string;
}

export interface LookupHit {
  source: string;
  name?: string;
  domain?: string;
  logo?: string;
  naf?: string;
  siren?: string;
  score: number;
}

export type Fetcher = (url: string) => Promise<Response>;

/** One online source able to identify a merchant from its bank label. */
export interface LookupProvider {
  id: string;
  label: string;
  resolve: (q: LookupQuery, fetcher: Fetcher) => Promise<LookupHit | undefined>;
}

export class RateLimitError extends Error {}

const getJson = async <T>(fetcher: Fetcher, url: string): Promise<T> => {
  const res = await fetcher(url);
  if (res.status === 429) throw new RateLimitError('rate limited');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
};

const MIN_SCORE = 0.8;
/** Register activities that are never shop counters (property SCI, holdings, consulting, events). */
const NON_MERCHANT_NAF = ['68.20', '64.2', '70.1', '66.1', '66.2', '82', '41'];
/** Candidate-side coverage counts less: bank labels are truncated, register names are long. */
const matchScore = (query: string, candidate: string) =>
  Math.min(nameSimilarity(query, candidate), nameSimilarity(candidate, query) + 0.25);

interface ReEtab {
  liste_enseignes?: string[] | null;
  libelle_commune?: string | null;
  etat_administratif?: string;
}
interface ReResult {
  siren: string;
  nom_complet: string;
  activite_principale?: string;
  etat_administratif?: string;
  matching_etablissements?: ReEtab[];
}

/** French company register (SIRENE), keyless and CORS-enabled. Gives official name + NAF activity. */
export const rechercheEntreprises: LookupProvider = {
  id: 'recherche-entreprises',
  label: 'API Recherche d’entreprises (data.gouv.fr)',
  async resolve(q, fetcher) {
    const dept = cityDepartement(q.city);
    if (q.city && !dept) return undefined;
    const url =
      `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q.text)}&per_page=10&etat_administratif=A` +
      (dept ? `&departement=${dept}` : '');
    const { results } = await getJson<{ results: ReResult[] }>(fetcher, url);
    const scored = results
      .filter((r) => !NON_MERCHANT_NAF.some((p) => r.activite_principale?.startsWith(p)))
      .flatMap((r) => {
        const etabs = r.matching_etablissements ?? [];
        const signs = etabs.flatMap((e) => (e.liste_enseignes ?? []).map((name) => ({ name, commune: e.libelle_commune })));
        const candidates = [...signs, ...etabs.map((e) => ({ name: r.nom_complet, commune: e.libelle_commune }))];
        if (!candidates.length) candidates.push({ name: r.nom_complet, commune: null });
        return candidates.filter((c) => !dept || !!c.commune).map((c) => ({ r, name: c.name, score: matchScore(q.text, c.name) }));
      });
    const best = scored.sort((a, b) => b.score - a.score)[0];
    if (!best || best.score < MIN_SCORE) return undefined;
    const naf = best.r.activite_principale ?? undefined;
    return {
      source: this.id,
      name: titleCase(best.name.replace(/\s*\(.*\)$/, '')),
      naf,
      siren: best.r.siren,
      score: best.score,
    };
  },
};

interface WdSearch {
  search: { id: string; label?: string; description?: string }[];
}
const ORGANISATION =
  /entreprise|soci[ée]t[ée]|enseigne|marque|cha[iî]ne|magasin|distribut|restaura|company|brand|retail|chain|store|manufacturer|operator|business|corporation|service/i;
interface WdEntities {
  entities: Record<string, { claims?: Record<string, { mainsnak: { datavalue?: { value: unknown } } }[]> }>;
}

const HUMAN = 'Q5';
const commonsFile = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=128`;
const pickDomain = (urls: string[]) => {
  const hosts = urls.flatMap((u) => {
    try {
      return [new URL(u).hostname.replace(/^www\./, '')];
    } catch {
      return [];
    }
  });
  return hosts.find((h) => h.endsWith('.fr')) ?? hosts.find((h) => h.endsWith('.com')) ?? hosts[0];
};

/** Wikidata (open data): exact-label organisations with an official website and/or logo. */
export const wikidata: LookupProvider = {
  id: 'wikidata',
  label: 'Wikidata',
  async resolve(q, fetcher) {
    const api = 'https://www.wikidata.org/w/api.php?format=json&origin=*';
    const s = await getJson<WdSearch>(
      fetcher,
      `${api}&action=wbsearchentities&language=fr&uselang=fr&limit=5&search=${encodeURIComponent(q.text)}`,
    );
    const exact = s.search.filter(
      (h) =>
        h.label && ORGANISATION.test(h.description ?? '') && nameSimilarity(q.text, h.label) === 1 && nameSimilarity(h.label, q.text) === 1,
    );
    if (!exact.length) return undefined;
    const ids = exact.map((h) => h.id).join('|');
    const e = await getJson<WdEntities>(fetcher, `${api}&action=wbgetentities&props=claims&ids=${ids}`);
    for (const h of exact) {
      const claims = e.entities[h.id]?.claims ?? {};
      const values = (p: string) => (claims[p] ?? []).map((c) => c.mainsnak.datavalue?.value);
      if (values('P31').some((v) => (v as { id?: string })?.id === HUMAN)) continue;
      const strings = (p: string) => values(p).filter((v): v is string => typeof v === 'string');
      const domain = pickDomain(strings('P856'));
      const logoFile = strings('P154')[0];
      if (domain || logoFile) return { source: this.id, name: h.label, domain, logo: logoFile && commonsFile(logoFile), score: 1 };
    }
    return undefined;
  },
};

export const LOOKUP_PROVIDERS: LookupProvider[] = [rechercheEntreprises, wikidata, commonsLogoLookup];

const tryResolve = async (p: LookupProvider, q: LookupQuery, fetcher: Fetcher) => {
  try {
    return { hit: await p.resolve(q, fetcher) };
  } catch (e) {
    if (e instanceof RateLimitError) throw e;
    return { failed: true };
  }
};

/**
 * Query every provider and merge (register gives name/activity, Wikidata gives website/logo).
 * When a name was found but no website/logo, providers that missed are asked again with that name.
 */
export async function lookupMerchant(q: LookupQuery, fetcher: Fetcher, providers = LOOKUP_PROVIDERS): Promise<MerchantLookup> {
  const hits: LookupHit[] = [];
  const missed: LookupProvider[] = [];
  let failed = false;
  for (const p of providers) {
    const r = await tryResolve(p, q, fetcher);
    if (r.hit) hits.push(r.hit);
    else missed.push(p);
    failed ||= !!r.failed;
  }
  const first = <K extends keyof LookupHit>(k: K) => hits.find((h) => h[k] !== undefined)?.[k];
  const name = first('name') as string | undefined;
  if (name && !first('domain') && !first('logo') && normalizeText(name) !== normalizeText(q.text)) {
    for (const p of missed) {
      const r = await tryResolve(p, { ...q, text: name }, fetcher);
      if (r.hit) hits.push({ ...r.hit, name: undefined });
    }
  }
  return {
    query: q.text,
    city: q.city,
    status: hits.length ? 'found' : failed ? 'error' : 'not-found',
    name,
    domain: first('domain') as string | undefined,
    logo: first('logo') as string | undefined,
    naf: first('naf') as string | undefined,
    siren: first('siren') as string | undefined,
    sources: [...new Set(hits.map((h) => h.source))],
    fetchedAt: new Date().toISOString(),
    version: LOOKUP_VERSION,
  };
}

export interface LookupRunOptions {
  delayMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
  providers?: LookupProvider[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Resolve queries one by one, pacing requests and backing off on HTTP 429. */
export async function runLookups(
  queries: (LookupQuery & { merchantKey: string })[],
  fetcher: Fetcher,
  onResult: (merchantKey: string, result: MerchantLookup) => void,
  { delayMs = 400, maxRetries = 4, signal, providers }: LookupRunOptions = {},
): Promise<void> {
  for (const q of queries) {
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) return;
      try {
        onResult(q.merchantKey, await lookupMerchant(q, fetcher, providers));
        break;
      } catch (e) {
        if (!(e instanceof RateLimitError) || attempt >= maxRetries) break;
        await sleep(delayMs * 2 ** (attempt + 2));
      }
    }
    await sleep(delayMs);
  }
}

/** Providers enabled in settings (missing entry = enabled). */
export const enabledLookupProviders = (enabled: Record<string, boolean>, providers = LOOKUP_PROVIDERS) =>
  providers.filter((p) => enabled[p.id] !== false);

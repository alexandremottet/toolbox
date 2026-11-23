import { RateLimitError, type Fetcher, type LookupProvider } from './lookup';
import { nameSimilarity, normalizeText, tokenMatch } from './text';

export interface LogoCandidate {
  url: string;
  title: string;
  source: string;
  /** Source sends CORS headers, so the image can be embedded as a data URL. */
  embeddable: boolean;
}

export interface LogoSearchQuery {
  name: string;
  domain?: string;
}

export interface LogoSearchConfig {
  brandfetchClientId?: string;
  googleApiKey?: string;
  googleCx?: string;
}

/** One source of candidate images for the logo picker. */
export interface LogoSearchProvider {
  id: string;
  label: string;
  /** Config keys required before this provider can run. */
  requires: (keyof LogoSearchConfig)[];
  search: (q: LogoSearchQuery, fetcher: Fetcher, config: LogoSearchConfig) => Promise<LogoCandidate[]>;
}

const json = async <T>(fetcher: Fetcher, url: string): Promise<T> => {
  const res = await fetcher(url);
  if (res.status === 429) throw new RateLimitError('rate limited');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
};

/** Favicons of the known website. */
export const faviconLogos: LogoSearchProvider = {
  id: 'favicon',
  label: 'Website favicon',
  requires: [],
  async search(q) {
    if (!q.domain) return [];
    return [
      {
        url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(q.domain)}&sz=128`,
        title: q.domain,
        source: 'Google favicon',
        embeddable: false,
      },
      { url: `https://icons.duckduckgo.com/ip3/${q.domain}.ico`, title: q.domain, source: 'DuckDuckGo favicon', embeddable: false },
    ];
  },
};

interface CommonsResponse {
  query?: { pages: Record<string, { title: string; index?: number; imageinfo?: { thumburl?: string; url: string }[] }> };
}

/** Wikimedia Commons file search: keyless, CORS-enabled. */
export const commonsLogos: LogoSearchProvider = {
  id: 'commons',
  label: 'Wikimedia Commons',
  requires: [],
  async search(q, fetcher) {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=10' +
      `&prop=imageinfo&iiprop=url&iiurlwidth=128&gsrsearch=${encodeURIComponent(`${q.name} logo`)}`;
    const r = await json<CommonsResponse>(fetcher, url);
    return Object.values(r.query?.pages ?? {})
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .flatMap((p) => {
        const info = p.imageinfo?.[0];
        return info
          ? [{ url: info.thumburl ?? info.url, title: p.title.replace(/^File:/, ''), source: 'Wikimedia Commons', embeddable: true }]
          : [];
      });
  },
};

interface BrandfetchHit {
  name?: string;
  domain: string;
  icon?: string;
}

/** Brandfetch Brand Search (free, needs a client id from developers.brandfetch.com). */
export const brandfetchLogos: LogoSearchProvider = {
  id: 'brandfetch',
  label: 'Brandfetch',
  requires: ['brandfetchClientId'],
  async search(q, fetcher, config) {
    const hits = await json<BrandfetchHit[]>(
      fetcher,
      `https://api.brandfetch.io/v2/search/${encodeURIComponent(q.name)}?c=${encodeURIComponent(config.brandfetchClientId!)}`,
    );
    return hits.flatMap((h) =>
      h.icon ? [{ url: h.icon, title: `${h.name ?? h.domain} (${h.domain})`, source: 'Brandfetch', embeddable: false }] : [],
    );
  },
};

interface GoogleCseResponse {
  items?: { link: string; title: string; image?: { thumbnailLink?: string } }[];
}

/** Google Custom Search JSON API, image mode (own API key + search engine id). */
export const googleImageLogos: LogoSearchProvider = {
  id: 'google-cse',
  label: 'Google Images (Custom Search API)',
  requires: ['googleApiKey', 'googleCx'],
  async search(q, fetcher, config) {
    const url =
      `https://www.googleapis.com/customsearch/v1?searchType=image&num=10&key=${encodeURIComponent(config.googleApiKey!)}` +
      `&cx=${encodeURIComponent(config.googleCx!)}&q=${encodeURIComponent(`${q.name} logo`)}`;
    const r = await json<GoogleCseResponse>(fetcher, url);
    return (r.items ?? []).map((i) => ({
      url: i.image?.thumbnailLink ?? i.link,
      title: i.title,
      source: 'Google Images',
      embeddable: false,
    }));
  },
};

export const LOGO_SEARCH_PROVIDERS: LogoSearchProvider[] = [faviconLogos, commonsLogos, brandfetchLogos, googleImageLogos];

/** Manual fallback: Google Images results page for the user to pick and paste/drag an image. */
export const googleImagesUrl = (name: string) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${name} logo`)}`;

/** Run every configured provider, keeping the first `limit` candidates. */
export async function searchLogos(
  q: LogoSearchQuery,
  fetcher: Fetcher,
  config: LogoSearchConfig = {},
  providers = LOGO_SEARCH_PROVIDERS,
  limit = 10,
): Promise<{ candidates: LogoCandidate[]; errors: string[] }> {
  const ready = providers.filter((p) => p.requires.every((k) => !!config[k]));
  const settled = await Promise.allSettled(ready.map((p) => p.search(q, fetcher, config)));
  const errors = settled.flatMap((s, i) => (s.status === 'rejected' ? [`${ready[i]!.label}: ${String(s.reason)}`] : []));
  const seen = new Set<string>();
  const candidates = settled
    .flatMap((s) => (s.status === 'fulfilled' ? s.value : []))
    .filter((c) => !seen.has(c.url) && !!seen.add(c.url))
    .slice(0, limit);
  return { candidates, errors };
}

const LOGO_FILE = /\blogo\b/i;
/** File-name words that describe the image, not the brand. */
const IMAGE_WORDS =
  /^(LOGO|LOGOTYPE|ICON|SVG|PNG|JPG|NEW|OFFICIAL|SQUARE|BLACK|WHITE|COLOU?R|RGB|GREEN|RED|BLUE|TEXT|WITH|WITHOUT|FULL|TRANSPARENT|VERSION|V\d+|\d+(PX)?)$/;
const brandWords = (title: string) =>
  normalizeText(title.replace(/\.[a-z]+$/i, ''))
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 2 && !IMAGE_WORDS.test(w));
/** Every merchant word is in the file name and every brand word of the file name is in the merchant. */
const sameBrand = (merchant: string, title: string) => {
  const words = brandWords(title);
  const query = normalizeText(merchant)
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 2);
  return words.length > 0 && nameSimilarity(merchant, words.join(' ')) === 1 && words.every((w) => query.some((q) => tokenMatch(q, w)));
};

/**
 * Autonomous logo: first Commons file named like "<merchant> logo" whose name covers every merchant word.
 * Runs inside the lookup queue, so no user action is needed.
 */
export const commonsLogoLookup: LookupProvider = {
  id: 'commons-logo',
  label: 'Wikimedia Commons (logo)',
  async resolve(q, fetcher) {
    const hits = await commonsLogos.search({ name: q.text }, fetcher, {});
    const best = hits.find((h) => LOGO_FILE.test(h.title) && sameBrand(q.text, h.title));
    return best && { source: this.id, logo: best.url, score: 1 };
  },
};

import { BRAND_BY_ID, matchBrand, normalizeText, type Brand } from './brands';
import { categoryGroup, createCategoryRegistry } from './categories';
import { subLabelResolver } from './sublabels';
import { cleanMerchant, detectKind, guessDomain, isSelf, transferCounterpart } from './normalize';
import { firstMatch, regexTable, type Rule } from '@toolbox/rules';
import { LOOKUP_VERSION } from '@toolbox/merchant-lookup';
import { categoryFromNaf } from './naf';
import { AUTO_LOGO_SOURCE } from './types';
import type {
  AppData,
  CategoryId,
  EnrichedOperation,
  LogoChoice,
  MerchantLabelKey,
  MerchantLookup,
  Operation,
  OperationKind,
} from './types';

const KEYWORD_TABLE: readonly (readonly [RegExp, CategoryId])[] = [
  [
    /BOULANGERIE|\bBOUL\b|FOURNIL|FOUNIL|\bPAIN\b|PATISSERIE|FROMAGER|\bFROM\b|BOUCHERIE|CHARCUTERIE|PRIMEUR|\bPRIM\b|CAVE A VIN|CHOCOLAT|EPICERIE/,
    'bakery',
  ],
  [/SUPERMARCHE|SUPERMARKET|MARKT|\bMARKET\b|\bBIO\b|PROXI|SPAR\b|\bVIVAL\b|UTILE/, 'groceries'],
  [
    /RESTAURANT|RESTO|\bCAFE\b|KAFFEE|COFFEE|BRASSERIE|PIZZ|SUSHI|BURGER|KEBAB|\bBAR\b|BISTRO|GOZLEME|SEOUL|JAPAN|THAI|TACOS|CREPERIE|TRAITEUR|SALON DE THE|GLACE|GLACO|CANTINE/,
    'restaurants',
  ],
  [/PHARMA|\bPHIE\b|MEDECIN|DOCTEUR|\bDR\b|DENTI|KINE|OSTEO|OPTIC|LABORATOIRE|CLINIQUE|HOPITAL|HOSPITAL/, 'health'],
  [/PARK|PEAGE|AUTOROUTE|\bTAXI\b|\bVTC\b|TRANSPORT|\bBUS\b|METRO|TRAM|VELO|CYCLE/, 'transport'],
  [/STATION|CARBURANT|\bDAC\b|\bAVIA\b|GARAGE|\bAUTO\b|PNEU|CONTROLE TECH|LAVAGE/, 'car'],
  [/HOTEL|HOSTEL|CAMPING|GITE|VACANCES|AIRLINES|AEROPORT|AIRPORT/, 'travel'],
  [
    /LIBRAIRIE|CINEMA|\bJEUX\b|GAMES|MUSEE|THEATRE|CONCERT|SPECTACLE|BILLET|PISCINE|ESCALADE|BOWLING|DISQUAIRE|PAPETERIE|ATELIER/,
    'leisure',
  ],
  [/ASSURANCE|\bASSU\b|MUTUELLE|PREVOYANCE/, 'insurance'],
  [/IMPOT|TRESOR|AMENDE|\bANTAI\b/, 'taxes'],
  [/ASSOCIATION|ADHESION|FONDATION|\bNGO\b|\bDON\b|SYNDICAT|SOLIDAIRES|\bONG\b/, 'donations'],
  [/BRICO|JARDIN|QUINCAILL|MEUBLE|DECO|PLANT|ROBINET|MATERIAUX/, 'home-diy'],
  [/COIFF|SALON|BARBER|ESTHETI|PARFUM|COSMETI/, 'shopping'],
  [/VETEMENT|TEXTILE|CHAUSS|SPORT|MODE\b/, 'clothing'],
  [/INFORMATIQUE|COMPUTER|ELECTRONI|PHONE|DIGITAL/, 'electronics'],
  [/LOYER|SYNDIC|AGENCE IMMO|FONCIA|NEXITY|CITYA/, 'housing'],
  [/DUTY FREE|BOUTIQUE|STORE|SHOP|MAGASIN/, 'shopping'],
];

const COMPANY = /\b(SAS|SA|SARL|SASU|EURL|GMBH|LTD|LIMITED|INC|LLC|BV|SPA|SNC|SCI)\b|SALAIRE|PAIE\b|REMUNERATION/;
const TRANSFER_KINDS: OperationKind[] = ['transfer-in', 'transfer-out', 'cancel'];
// Bank-generated lines: a brand match there is a false positive ("TOTAL INCIDENTS" is not TotalEnergies).
const BANK_KINDS: OperationKind[] = ['fee', 'interest', 'loan'];
const SAVINGS = /^(LIVRET|LDD|LEP|PEL|CEL|COMPTE EPARGNE|EPARGNE)\b/;

interface Ctx {
  op: Operation;
  kind: OperationKind;
  text: string;
  counterpart?: string;
  brand?: Brand;
  selfNames: string[];
  lookups: Record<string, MerchantLookup>;
  /** Occurrences of each check amount (cents), to tell recurring checks apart. */
  checkCounts: Map<number, number>;
}

interface Derived {
  merchantKey: string;
  merchant: string;
  baseCategory: CategoryId;
  brandId?: string;
  domain?: string;
  labelKey?: MerchantLabelKey;
  labelParam?: string;
  lookupQuery?: { text: string; city?: string };
  lookup?: MerchantLookup;
  selfTransfer?: boolean;
}

const builtin = (merchantKey: string, labelKey: MerchantLabelKey, baseCategory: CategoryId, labelParam?: string): Derived => ({
  merchantKey,
  merchant: merchantKey,
  labelKey,
  labelParam,
  baseCategory,
});

/** Fallback category of an unidentified merchant: keyword table, then kind/sign defaults. */
const FALLBACK_CATEGORY: Rule<Ctx, CategoryId>[] = [
  ...regexTable<Ctx, CategoryId>((c) => c.text, KEYWORD_TABLE),
  { when: (c) => c.kind === 'fee', then: 'bank-fees' },
  { when: (c) => c.kind === 'transfer-out', then: 'transfers-out' },
  { when: (c) => c.kind === 'transfer-in' && COMPANY.test(c.text) && c.op.amount >= 1000, then: 'salary' },
  { when: (c) => c.kind === 'transfer-in', then: 'other-income' },
  { when: (c) => c.op.amount > 0 && (c.kind === 'card-refund' || c.kind === 'cancel'), then: 'refunds' },
  { when: (c) => c.op.amount > 0, then: 'other-income' },
];

const merchantFromLabel = (c: Ctx): Derived => {
  const { key, label, city } = cleanMerchant(c.op.name);
  const merchantKey = `M:${key}`;
  const lookup = c.lookups[merchantKey];
  const found = lookup?.status === 'found' ? lookup : undefined;
  return {
    merchantKey,
    merchant: found?.name ?? label,
    domain: guessDomain(c.op.name) ?? found?.domain,
    baseCategory: (c.op.amount < 0 ? categoryFromNaf(found?.naf) : undefined) ?? firstMatch(FALLBACK_CATEGORY, c) ?? 'other',
    lookupQuery: key.replace(/[^A-Z]/g, '').length >= 3 ? { text: key, city } : undefined,
    lookup,
  };
};

const cents = (amount: number) => Math.round(amount * 100);
const RECURRING_CHECK_MIN = 2;

/** Ordered identification rules: first match wins. */
const MERCHANT_RULES: Rule<Ctx, Derived>[] = [
  {
    when: (c) => !!c.counterpart && !c.brand && isSelf(c.counterpart, c.selfNames),
    then: { ...builtin('SELF', 'self', 'internal'), selfTransfer: true },
  },
  {
    when: (c) => !!c.counterpart && !c.brand && SAVINGS.test(c.counterpart),
    then: (c) => {
      const { key, label } = cleanMerchant(c.counterpart!);
      return { merchantKey: `P:${key}`, merchant: label, baseCategory: 'internal' };
    },
  },
  {
    when: (c) => !!c.counterpart && !c.brand,
    then: (c) => {
      const { key, label } = cleanMerchant(c.counterpart!);
      return { merchantKey: `P:${key}`, merchant: label, baseCategory: c.op.amount < 0 ? 'transfers-out' : 'other-income' };
    },
  },
  {
    when: (c) => !!c.brand,
    then: ({ brand, op }) => ({
      merchantKey: `B:${brand!.id}`,
      merchant: brand!.name,
      brandId: brand!.id,
      domain: brand!.domain,
      baseCategory: op.amount > 0 && brand!.incomeCategory ? brand!.incomeCategory : brand!.category,
    }),
  },
  {
    when: (c) => c.kind === 'loan',
    then: (c) => {
      const acct = /^\d{5,}/.exec(c.op.name)?.[0];
      if (acct) return builtin(`LOAN:${acct}`, 'loan', 'housing', acct.slice(-4));
      const { key, label } = cleanMerchant(c.op.name.replace(/\s+ECH\b.*$/i, ''));
      return { merchantKey: `LOAN:${key}`, merchant: label, baseCategory: 'housing' };
    },
  },
  {
    when: (c) => c.kind === 'check' && (c.checkCounts.get(cents(c.op.amount)) ?? 0) >= RECURRING_CHECK_MIN,
    then: (c) => builtin(`CHK:${cents(c.op.amount)}`, 'recurringCheck', 'cash', Math.abs(c.op.amount).toFixed(2)),
  },
  { when: (c) => c.kind === 'check', then: builtin('CHECKS', 'checks', 'cash') },
  { when: (c) => c.kind === 'cash', then: builtin('CASH', 'cash', 'cash') },
  { when: (c) => c.kind === 'interest' && c.op.amount < 0, then: builtin('INTEREST:DEBIT', 'interest', 'bank-fees') },
  { when: (c) => c.kind === 'interest', then: builtin('INTEREST', 'interest', 'other-income') },
  { when: () => true, then: merchantFromLabel },
];

function derive(op: Operation, data: AppData, checkCounts: Map<number, number>): Derived & { kind: OperationKind } {
  const kind = detectKind(op);
  const isTransfer = TRANSFER_KINDS.includes(kind);
  const counterpart = isTransfer ? transferCounterpart(op.name) : undefined;
  const brand = matchBrand(op.name, isTransfer ? '' : op.memo);
  const ctx: Ctx = {
    op,
    kind,
    text: normalizeText(op.name),
    counterpart,
    brand: BANK_KINDS.includes(kind) && brand?.category !== 'bank-fees' ? undefined : brand,
    selfNames: data.settings.selfNames,
    lookups: data.lookups ?? {},
    checkCounts,
  };
  return { kind, ...firstMatch(MERCHANT_RULES, ctx)! };
}

/** Category precedence: per-operation override, per-merchant override, derived. */
type PrecedenceCtx = { d: Derived; op: Operation; data: AppData; known: (id: CategoryId) => boolean };
const CATEGORY_PRECEDENCE: Rule<PrecedenceCtx, CategoryId>[] = [
  {
    when: ({ op, data, known }) => known(data.overrides.opCategory[op.id]!),
    then: ({ op, data }) => data.overrides.opCategory[op.id]!,
  },
  {
    when: ({ d, data, known }) => !d.selfTransfer && known(data.overrides.merchantCategory[d.merchantKey]!),
    then: ({ d, data }) => data.overrides.merchantCategory[d.merchantKey]!,
  },
  { when: () => true, then: ({ d }) => d.baseCategory },
];

const firstOfNextMonth = (date: string) => {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
};

/** A salary paid at the end of a month funds the next one. */
export const periodDate = (date: string, category: CategoryId, salaryNextMonthFromDay: number) =>
  category === 'salary' && salaryNextMonthFromDay > 0 && Number(date.slice(8, 10)) >= salaryNextMonthFromDay
    ? firstOfNextMonth(date)
    : date;

const autoLogo = (l?: MerchantLookup): LogoChoice | undefined =>
  l?.status === 'found' && l.logo ? { kind: 'url', value: l.logo, source: AUTO_LOGO_SOURCE } : undefined;

/** Enrich stored operations with kind, merchant, brand, category and visibility. */
export function enrich(data: AppData): EnrichedOperation[] {
  const hiddenExtracts = new Set(data.extracts.filter((e) => e.hidden).map((e) => e.id));
  const hiddenOps = new Set(data.hiddenOps);
  const { merchantDomain, merchantLabel } = data.overrides;
  const registry = createCategoryRegistry(data.customCategories);
  const known = (id?: CategoryId) => !!id && registry.has(id);
  const subLabel = subLabelResolver(data.subLabelRules ?? [], data.overrides.opSubLabel ?? {});
  const checkCounts = new Map<number, number>();
  for (const op of data.operations)
    if (detectKind(op) === 'check') checkCounts.set(cents(op.amount), (checkCounts.get(cents(op.amount)) ?? 0) + 1);
  return data.operations.map((op) => {
    const full = derive(op, data, checkCounts);
    const { selfTransfer: _self, baseCategory: _base, ...d } = full;
    const hidden = hiddenOps.has(op.id);
    const brand = d.brandId ? BRAND_BY_ID[d.brandId] : undefined;
    const label = merchantLabel[d.merchantKey];
    const category = firstMatch(CATEGORY_PRECEDENCE, { d: full, op, data, known })!;
    return {
      ...op,
      ...d,
      merchant: label ?? d.merchant,
      labelKey: label ? undefined : d.labelKey,
      domain: merchantDomain[d.merchantKey] ?? d.domain ?? brand?.domain,
      logo: data.logos?.[d.merchantKey] ?? autoLogo(d.lookup),
      category,
      subLabel: subLabel(op, category),
      periodDate: periodDate(op.date, category, data.settings.salaryNextMonthFromDay ?? 0),
      hidden,
      visible: op.sources.some((s) => !hiddenExtracts.has(s)) && !hidden,
    };
  });
}

/** Merchants worth an online lookup: unidentified label, no cached result, no manual override. */
export function pendingLookups(ops: EnrichedOperation[], data: AppData, retryUnresolved = false) {
  const out = new Map<string, { text: string; city?: string }>();
  for (const o of ops) {
    if (!o.lookupQuery || out.has(o.merchantKey)) continue;
    const cached = data.lookups?.[o.merchantKey];
    const stale = cached && cached.version !== LOOKUP_VERSION;
    if (cached && !stale && !(retryUnresolved && cached.status !== 'found')) continue;
    if (data.overrides.merchantCategory[o.merchantKey] && data.overrides.merchantDomain[o.merchantKey]) continue;
    out.set(o.merchantKey, o.lookupQuery);
  }
  return [...out.entries()].map(([merchantKey, q]) => ({ merchantKey, ...q }));
}

export { categoryGroup };

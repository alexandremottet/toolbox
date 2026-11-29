import { CITIES, cityDepartement, nameSimilarity, normalizeText, titleCase, tokenMatch } from '@toolbox/merchant-lookup';
import { firstMatch, pipeline, regexTable, replace, type Rule } from '@toolbox/rules';
import type { OperationKind, RawOperation } from './types';

type KindCtx = { memo: string; name: string; trnType: string; amount: number };
const bySign = (out: OperationKind, inn: OperationKind) => (c: KindCtx) => (c.amount < 0 ? out : inn);

const KIND_RULES: Rule<KindCtx, OperationKind>[] = [
  ...regexTable<KindCtx, OperationKind>(
    (c) => c.memo,
    [
      [/^PAIEMENT (PAR )?CARTE/, 'card'],
      [/^AVOIR/, 'card-refund'],
      [/^PRELEVEMENT/, 'direct-debit'],
      [/^VIREMENT (EMIS|DE VOTRE PART)/, 'transfer-out'],
      [/^VIREMENT (EN VOTRE FAVEUR|RECU)/, 'transfer-in'],
      [/^REMBOURSEMENT DE PRET|ECHEANCE PRET|^PRET\b.*\bECH\b/, 'loan'],
      [/^(COTISATION|FRAIS|COMMISSION|AGIOS|TENUE DE COMPTE|TOTAL INCIDENTS|INCIDENTS?\b)/, 'fee'],
      [/^CHEQUE/, 'check'],
      [/^(CB )?(RETRAIT|DAB)\b/, 'cash'],
      [/^ANNUL/, 'cancel'],
      [/^INTERETS/, 'interest'],
    ],
  ),
  { when: (c) => /^(VIR|VIREMENT|WEB|WERO)\b/.test(c.name), then: bySign('transfer-out', 'transfer-in') },
  { when: (c) => /^(CB|CARTE)\b|^X\d{4}\b/.test(c.name), then: bySign('card', 'card-refund') },
  { when: (c) => /^(PRLV|PRELEVEMENT)\b/.test(c.name), then: 'direct-debit' },
  ...regexTable<KindCtx, OperationKind>(
    (c) => c.trnType,
    [
      [/^POS$/, 'card'],
      [/^ATM$/, 'cash'],
      [/^CHECK$/, 'check'],
      [/^(FEE|SRVCHG)$/, 'fee'],
      [/^(INT|DIV)$/, 'interest'],
      [/^(DIRECTDEBIT|PAYMENT|REPEATPMT)$/, 'direct-debit'],
    ],
  ),
  { when: (c) => /^(XFER|CREDIT|DEP|DEBIT)$/.test(c.trnType), then: bySign('transfer-out', 'transfer-in') },
];

export function detectKind(op: Pick<RawOperation, 'memo' | 'name' | 'trnType' | 'amount'>): OperationKind {
  const name = normalizeText(op.name);
  // Some banks (LCL) leave MEMO empty and put the whole label in NAME.
  const ctx: KindCtx = { memo: normalizeText(op.memo) || name, name, trnType: op.trnType.toUpperCase(), amount: op.amount };
  return firstMatch(KIND_RULES, ctx) ?? 'other';
}

const TRANSFER_PREFIX =
  /^(ANNUL\.? OPE\.? DEBITRICES |)?(VIR(EMENT)?(\.? ?PERMANENT)?( SEPA)?( INST(ANTANE)?)?( WERO)?|WEB|WERO|PRLV)\s+((VERS|DE|POUR|FROM|TO)\s+)?/;
const CIVILITY = /^(DE\s+)?(MONSIEUR|MADAME|MLLE|MME|MR|M|MRS|MS)\s+/;
const TRANSFER_MARKERS = [TRANSFER_PREFIX, CIVILITY, /\bVIREMENT DE$/];
const COUNTERPART_STEPS = [replace(TRANSFER_PREFIX), replace(CIVILITY), replace(/\s+(VIREMENT DE|INTERNET)$/), replace(CIVILITY)];

/** Counterpart of a transfer, or undefined when name does not look like a transfer. */
export function transferCounterpart(name: string): string | undefined {
  const n = normalizeText(name).trim();
  if (!TRANSFER_MARKERS.some((re) => re.test(n))) return undefined;
  return pipeline(COUNTERPART_STEPS, n).trim() || undefined;
}

const IGNORED_NAME_TOKENS = /^(MONSIEUR|MADAME|MR|MME|MLLE|DE|ET)$/;
export const nameTokens = (s: string): string[] =>
  normalizeText(s)
    .split(/[^A-Z]+/)
    .filter((t) => t.length >= 2 && !IGNORED_NAME_TOKENS.test(t));

/** True when counterpart tokens equal one of the self names (order-insensitive, truncation-tolerant). */
export function isSelf(counterpart: string, selfNames: string[]): boolean {
  const ct = nameTokens(counterpart);
  return (
    ct.length > 0 && selfNames.map(nameTokens).some((st) => st.length === ct.length && ct.every((c) => st.some((x) => tokenMatch(c, x))))
  );
}

const OWNER_MENTION = /\b(?:MONSIEUR|MADAME|MME|MR)\s+([A-Z-]{2,})\s+([A-Z-]{2,})/;

/** Guess account owner from "MONSIEUR X Y" mentions in memos. */
export function detectOwnerNames(ops: RawOperation[]): string[] {
  const counts = new Map<string, number>();
  for (const op of ops) {
    const m = OWNER_MENTION.exec(normalizeText(op.memo));
    if (!m) continue;
    const key = [m[1], m[2]].sort().join(' ');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? [best[0]] : [];
}

const NOISE_SUFFIX = ['FRANCE', 'FR', 'CEDEX'];

const cityFor = (t: string, loose: boolean): string | undefined =>
  t.length >= 2 ? CITIES.find((c) => c.startsWith(t) && (t.length >= 3 || loose)) : undefined;

const CARD_STEPS = [
  replace(/\s+/g, ' '),
  (s: string) => s.trim(),
  replace(/^(CARTE\s+)?X\d{4}\s+/i),
  replace(/^CB\s+/i),
  replace(/^PRLV(\s+SEPA)?\s+/i),
  replace(/\s+\d{2}\/\d{2}(\s+\d{2}H\d{2})?$/i),
  replace(/^\d{5,}\s+/),
];
const PAYMENT_PREFIX = /^(SP|SQ|SUMUP|MP|PAYPAL|ZTL|IZ|STRIPE|PAYPLUG|LYDIA|HELLOASSO|ADEO|UKOGF|MOL)\s*\*\s*|^(SP|SQ)\s+/;
const LEADING_ARTICLE = /^(AU|AUX|A|L|LE|LA|LES)$/;
const KEEP_TOKEN = (t: string) => !!t && !/\d/.test(t) && /[A-Z]{2,}|^[A-Z]&[A-Z]$/.test(t);

export interface CleanMerchant {
  key: string;
  label: string;
  city?: string;
}

/** Clean NAME into a stable merchant key, display label and city hint. */
export function cleanMerchant(name: string): CleanMerchant {
  const n = pipeline(CARD_STEPS, name);
  let tokens = normalizeText(n).replace(PAYMENT_PREFIX, '').split(' ').filter(KEEP_TOKEN);
  let city: string | undefined;
  for (;;) {
    const last = tokens[tokens.length - 1];
    if (tokens.length <= 1 || !last) break;
    const c = NOISE_SUFFIX.includes(last) ? undefined : cityFor(last, tokens.length >= 3);
    if (!c && !NOISE_SUFFIX.includes(last)) break;
    city ??= c;
    tokens = tokens.slice(0, -1);
  }
  while (tokens.length > 1 && LEADING_ARTICLE.test(tokens[0]!)) tokens = tokens.slice(1);
  const key =
    tokens
      .join(' ')
      .replace(/[^A-Z0-9& .-]/g, '')
      .trim() ||
    normalizeText(n) ||
    'UNKNOWN';
  return { key, label: titleCase(key), city };
}

const DOMAIN_IN_LABEL = /(?:WWW\.)?([A-Z0-9-]{2,}\.(?:COM|FR|DE|NET|ORG|IO|EU|IT|ES|NL|BE|CO\.UK|UK|MARKET|SHOP|STORE|NGO|APP|DEV))\b/i;

/** Domain explicitly written in a label, e.g. "SP KORKSTOFFE.DE MEE" -> korkstoffe.de */
export const guessDomain = (name: string) => DOMAIN_IN_LABEL.exec(normalizeText(name))?.[1]?.toLowerCase();

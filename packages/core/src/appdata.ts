import { detectOwnerNames } from './normalize';
import { firstMatch, type Rule } from '@comptes/rules';
import { DEFAULT_SUBLABEL_RULES } from './sublabels';
import { contentPool, overlapCheck, type OverlapCheck } from './overlap';
import { APP_DATA_FORMAT, APP_DATA_VERSION } from './types';
import type { Account, AppData, Extract, Operation, ParsedExtract } from './types';

const BANK_NAMES: Record<string, string> = {
  '16806': 'Crédit Agricole Centre France',
  '18706': 'Crédit Agricole Île-de-France',
  '13306': 'Crédit Agricole Aquitaine',
  '30004': 'BNP Paribas',
  '30003': 'Société Générale',
  '30002': 'LCL',
  '20041': 'La Banque Postale',
  '10278': 'Crédit Mutuel',
  '30066': 'CIC',
  '10107': 'BRED',
  '40618': 'BoursoBank',
  '14518': 'Fortuneo',
  '17515': "Caisse d'Épargne",
  '10907': 'Banque Populaire',
  '16958': 'Shine',
  '30438': 'ING',
  '12869': 'Hello bank!',
};

export const bankName = (bankId: string) => BANK_NAMES[bankId] ?? (/^\d{5}$/.test(bankId) ? `Bank ${bankId}` : bankId);

export function createEmptyAppData(): AppData {
  const now = new Date().toISOString();
  return {
    format: APP_DATA_FORMAT,
    version: APP_DATA_VERSION,
    createdAt: now,
    updatedAt: now,
    accounts: {},
    extracts: [],
    operations: [],
    hiddenOps: [],
    overrides: { merchantCategory: {}, opCategory: {}, merchantDomain: {}, merchantLabel: {}, opSubLabel: {} },
    settings: { selfNames: [], logoProvider: 'google', onlineLookup: true, lookupProviders: {}, salaryNextMonthFromDay: 20 },
    lookups: {},
    customCategories: [],
    subLabelRules: structuredClone(DEFAULT_SUBLABEL_RULES),
    logos: {},
    ui: {},
  };
}

/** Fill fields added after a save was written (forward-compatible load). */
const LEGACY_KEY = /^M:PRLV( SEPA)? /;
const migrateKeys = <V>(map: Record<string, V> = {}): Record<string, V> =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k.replace(LEGACY_KEY, 'M:'), v]));

export function normalizeAppData(raw: Partial<AppData>): AppData {
  const base = createEmptyAppData();
  const o = { ...base.overrides, ...raw.overrides };
  return {
    ...base,
    ...raw,
    overrides: {
      ...o,
      merchantCategory: migrateKeys(o.merchantCategory),
      merchantLabel: migrateKeys(o.merchantLabel),
      merchantDomain: migrateKeys(o.merchantDomain),
    },
    settings: { ...base.settings, ...raw.settings },
    hiddenOps: raw.hiddenOps ?? [],
    lookups: raw.lookups ?? {},
    customCategories: raw.customCategories ?? [],
    subLabelRules: raw.subLabelRules ?? base.subLabelRules,
    logos: migrateKeys(raw.logos),
    ui: raw.ui ?? {},
  } as AppData;
}

export interface ImportReport {
  extracts: Extract[];
  added: number;
  duplicates: number;
  /** Known operations the bank re-exported under a new FITID: skipped, matched on date + amount + label. */
  fitIdChanged: number;
  overlaps: OverlapCheck[];
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Merge a parsed bank extract into app data. Operations are deduplicated per account by FITID, then by content. */
export function addExtract(data: AppData, fileName: string, parsed: ParsedExtract): { data: AppData; report: ImportReport } {
  const next: AppData = structuredClone(data);
  const byId = new Map(next.operations.map((o) => [o.id, o]));
  const report: ImportReport = { extracts: [], added: 0, duplicates: 0, fitIdChanged: 0, overlaps: [] };

  for (const acc of parsed.accounts) {
    const accountId = [acc.bankId, acc.branchId, acc.acctId].filter(Boolean).join('-');
    const prev = next.accounts[accountId];
    const account: Account = prev ?? {
      id: accountId,
      bankId: acc.bankId,
      branchId: acc.branchId,
      acctId: acc.acctId,
      acctType: acc.acctType,
      currency: acc.currency,
      label: `${bankName(acc.bankId)} ···${acc.acctId.slice(-4)}`,
    };
    if (acc.balance !== undefined && (!account.balanceDate || (acc.balanceDate ?? '') >= account.balanceDate)) {
      account.balance = acc.balance;
      account.balanceDate = acc.balanceDate;
    }
    next.accounts[accountId] = account;

    const extract: Extract = {
      id: rid(),
      fileName,
      importedAt: new Date().toISOString(),
      accountId,
      dtStart: acc.dtStart,
      dtEnd: acc.dtEnd,
      opCount: acc.operations.length,
      newOpCount: 0,
      hidden: false,
    };
    const known = next.operations.filter((o) => o.accountId === accountId);
    const pool = contentPool(known);
    const matches = new Map(acc.operations.map((raw) => [raw, byId.get(`${accountId}:${raw.fitId}`)]));
    for (const m of matches.values()) if (m) pool.remove(m);
    for (const [raw, m] of matches) if (!m) matches.set(raw, pool.take(raw));
    report.overlaps.push(...[overlapCheck(accountId, known, acc.operations, (raw) => !!matches.get(raw))].filter((c) => !!c));

    for (const raw of acc.operations) {
      const id = `${accountId}:${raw.fitId}`;
      const existing = matches.get(raw) ?? byId.get(id);
      if (existing) {
        if (!existing.sources.includes(extract.id)) existing.sources.push(extract.id);
        report.duplicates++;
        if (existing.id !== id) report.fitIdChanged++;
        continue;
      }
      const op: Operation = { ...raw, id, accountId, sources: [extract.id] };
      byId.set(id, op);
      next.operations.push(op);
      extract.newOpCount++;
      report.added++;
    }
    next.extracts.push(extract);
    report.extracts.push(extract);
  }

  next.operations.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.amount - b.amount));
  if (!next.settings.selfNames.length) next.settings.selfNames = detectOwnerNames(next.operations);
  next.updatedAt = new Date().toISOString();
  return { data: next, report };
}

/** Remove an extract; operations only referenced by it are dropped. */
export function removeExtract(data: AppData, extractId: string): AppData {
  const next: AppData = structuredClone(data);
  next.extracts = next.extracts.filter((e) => e.id !== extractId);
  next.operations = next.operations
    .map((o) => ({ ...o, sources: o.sources.filter((s) => s !== extractId) }))
    .filter((o) => o.sources.length > 0);
  const remaining = new Set(next.operations.map((o) => o.id));
  next.hiddenOps = next.hiddenOps.filter((id) => remaining.has(id));
  const used = new Set(next.operations.map((o) => o.accountId));
  for (const id of Object.keys(next.accounts)) if (!used.has(id)) delete next.accounts[id];
  next.updatedAt = new Date().toISOString();
  return next;
}

export function serializeAppData(data: AppData, analysis?: unknown): string {
  return JSON.stringify({ ...data, updatedAt: new Date().toISOString(), ...(analysis ? { analysis } : {}) });
}

type RawSave = Partial<AppData>;
const IMPORT_CHECKS: Rule<RawSave, string>[] = [
  { when: (r) => r.format !== APP_DATA_FORMAT, then: 'Not a comptes app-data export' },
  { when: (r) => r.version !== APP_DATA_VERSION, then: (r) => `Unsupported app-data version ${String(r.version)}` },
  { when: (r) => !Array.isArray(r.operations) || !Array.isArray(r.extracts), then: 'Malformed app-data export' },
  { when: (r) => typeof r.accounts !== 'object' || r.accounts === null, then: 'Malformed app-data export' },
];

/** Parse and validate an exported app-data JSON (the `analysis` snapshot is ignored and recomputed). */
export function parseAppData(json: string): AppData {
  const raw = JSON.parse(json) as Partial<AppData> & { analysis?: unknown };
  const failure = firstMatch(IMPORT_CHECKS, raw);
  if (failure) throw new Error(failure);
  const { analysis: _analysis, ...rest } = raw;
  return normalizeAppData(rest);
}

/** Merge another app-data save into the current one (extracts + ops union, overrides union). */
export function mergeAppData(a: AppData, b: AppData): AppData {
  const next: AppData = normalizeAppData(structuredClone(a));
  b = normalizeAppData(b);
  const byId = new Map(next.operations.map((o) => [o.id, o]));
  const knownExtracts = new Set(next.extracts.map((e) => e.id));
  for (const e of b.extracts) if (!knownExtracts.has(e.id)) next.extracts.push(e);
  for (const [id, acc] of Object.entries(b.accounts)) next.accounts[id] ??= acc;
  for (const op of b.operations) {
    const ex = byId.get(op.id);
    if (ex) ex.sources = [...new Set([...ex.sources, ...op.sources])];
    else {
      next.operations.push(structuredClone(op));
      byId.set(op.id, op);
    }
  }
  next.operations.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : x.amount - y.amount));
  next.hiddenOps = [...new Set([...next.hiddenOps, ...b.hiddenOps])];
  for (const k of Object.keys(next.overrides) as (keyof AppData['overrides'])[])
    next.overrides[k] = { ...b.overrides[k], ...next.overrides[k] } as never;
  next.settings.selfNames = [...new Set([...next.settings.selfNames, ...b.settings.selfNames])];
  next.lookups = { ...b.lookups, ...next.lookups };
  next.logos = { ...b.logos, ...next.logos };
  const knownCats = new Set(next.customCategories.map((c) => c.id));
  next.customCategories.push(...b.customCategories.filter((c) => !knownCats.has(c.id)));
  const knownRules = new Set(next.subLabelRules.map((r) => r.id));
  next.subLabelRules.push(...b.subLabelRules.filter((r) => !knownRules.has(r.id)));
  next.updatedAt = new Date().toISOString();
  return next;
}

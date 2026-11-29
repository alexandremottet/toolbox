import type { AppData, CategoryId, CustomCategory, LogoChoice, MerchantLookup, Settings, SubLabelRule } from '@toolbox/comptes-core';

/** Pure mutators applied on a draft copy of app data. */
type Mutator<A extends unknown[]> = (...args: A) => (d: AppData) => void;

const setOrDelete = <V>(map: Record<string, V>, key: string, value: V | null | undefined) => {
  if (value === null || value === undefined || value === '') delete map[key];
  else map[key] = value;
};

export const setMerchantCategory: Mutator<[string, CategoryId | null]> = (key, cat) => (d) =>
  setOrDelete(d.overrides.merchantCategory, key, cat);
export const setOpCategory: Mutator<[string, CategoryId | null]> = (id, cat) => (d) => setOrDelete(d.overrides.opCategory, id, cat);
/** Category picked on one operation applies to its whole merchant; self transfers ignore merchant overrides, so they stay per-operation. */
export const setOpMerchantCategory: Mutator<[{ id: string; merchantKey: string }, CategoryId | null]> = (op, cat) => (d) => {
  if (op.merchantKey === 'SELF') return setOrDelete(d.overrides.opCategory, op.id, cat);
  if (cat === null && op.id in d.overrides.opCategory) return void delete d.overrides.opCategory[op.id];
  delete d.overrides.opCategory[op.id];
  setOrDelete(d.overrides.merchantCategory, op.merchantKey, cat);
};
export const setOpSubLabel: Mutator<[string, string | null]> = (id, label) => (d) => {
  if (label === null) delete d.overrides.opSubLabel[id];
  else d.overrides.opSubLabel[id] = label;
};
export const renameMerchant: Mutator<[string, string | null]> = (key, label) => (d) =>
  setOrDelete(d.overrides.merchantLabel, key, label?.trim());
export const setMerchantDomain: Mutator<[string, string | null]> = (key, domain) => (d) =>
  setOrDelete(
    d.overrides.merchantDomain,
    key,
    domain
      ?.trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, ''),
  );
export const setLogo: Mutator<[string, LogoChoice | null]> = (key, logo) => (d) => setOrDelete(d.logos, key, logo);

export const setOpsHidden: Mutator<[string[], boolean]> = (ids, hidden) => (d) => {
  const set = new Set(d.hiddenOps);
  for (const id of ids) hidden ? set.add(id) : set.delete(id);
  d.hiddenOps = [...set];
};
export const setExtractHidden: Mutator<[string, boolean]> = (id, hidden) => (d) => {
  const e = d.extracts.find((x) => x.id === id);
  if (e) e.hidden = hidden;
};
export const renameAccount: Mutator<[string, string]> = (id, label) => (d) => {
  const a = d.accounts[id];
  if (a) a.label = label;
};

export const upsertCustomCategory: Mutator<[CustomCategory]> = (c) => (d) => {
  const i = d.customCategories.findIndex((x) => x.id === c.id);
  if (i >= 0) d.customCategories[i] = c;
  else d.customCategories.push(c);
};
export const deleteCustomCategory: Mutator<[CategoryId]> = (id) => (d) => {
  d.customCategories = d.customCategories.filter((c) => c.id !== id);
  for (const map of [d.overrides.merchantCategory, d.overrides.opCategory])
    for (const [k, v] of Object.entries(map)) if (v === id) delete map[k];
  d.subLabelRules = d.subLabelRules.filter((r) => r.category !== id);
};

export const upsertSubLabelRule: Mutator<[SubLabelRule]> = (r) => (d) => {
  const i = d.subLabelRules.findIndex((x) => x.id === r.id);
  if (i >= 0) d.subLabelRules[i] = r;
  else d.subLabelRules.push(r);
};
export const deleteSubLabelRule: Mutator<[string]> = (id) => (d) => {
  d.subLabelRules = d.subLabelRules.filter((r) => r.id !== id);
};

export const patchSettings: Mutator<[Partial<Settings>]> = (patch) => (d) => {
  d.settings = { ...d.settings, ...patch };
};
export const clearOverrides: Mutator<[]> = () => (d) => {
  d.overrides = { merchantCategory: {}, opCategory: {}, merchantDomain: {}, merchantLabel: {}, opSubLabel: {} };
};
export const putLookups: Mutator<[Record<string, MerchantLookup>]> = (entries) => (d) => {
  d.lookups = { ...d.lookups, ...entries };
};
export const dropLookups: Mutator<[(l: MerchantLookup) => boolean]> = (pred) => (d) => {
  d.lookups = Object.fromEntries(Object.entries(d.lookups).filter(([, l]) => !pred(l)));
};

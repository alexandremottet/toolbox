export const UI_DEFAULTS = {
  tab: 'overview',
  period: 'last12',
  account: '',
  q: '',
  catMode: 'eur',
  catSide: 'expense',
  cat: '',
  bSort: 'total',
  bCat: '',
  bQ: '',
  oQ: '',
  oCat: '',
  oExt: '',
  oVis: 'all',
} as const;

export type UiKey = keyof typeof UI_DEFAULTS;
export type Ui = Record<UiKey, string>;
export type SetUi = (patch: Partial<Ui>) => void;

const KEYS = Object.keys(UI_DEFAULTS) as UiKey[];

export const pickUi = (src: Record<string, string | undefined> | undefined): Partial<Ui> =>
  Object.fromEntries(KEYS.flatMap((k) => (src?.[k] !== undefined ? [[k, src[k]!]] : []))) as Partial<Ui>;

export const readUrlUi = (): Partial<Ui> => pickUi(Object.fromEntries(new URLSearchParams(location.search)));

/** Mirror non-default values in the query string without adding history entries. */
export function writeUrlUi(ui: Ui) {
  const params = new URLSearchParams();
  for (const k of KEYS) if (ui[k] && ui[k] !== UI_DEFAULTS[k]) params.set(k, ui[k]);
  const qs = params.toString();
  const url = `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`;
  if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', url);
}

/** Only non-default values, as stored in app data. */
export const compactUi = (ui: Ui): Record<string, string> =>
  Object.fromEntries(KEYS.filter((k) => ui[k] !== UI_DEFAULTS[k]).map((k) => [k, ui[k]]));

import { BOOT_BACKGROUND, DEFAULT_THEME, MODES, STORAGE_KEY, THEMES, type Mode, type Resolved } from './themes';

export * from './themes';

export interface ThemePrefs {
  mode: Mode;
  theme: string;
}

type Listener = (prefs: ThemePrefs, resolved: Resolved) => void;

const listeners = new Set<Listener>();
let legacyModeKey: string | undefined;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isMode(v: unknown): v is Mode {
  return typeof v === 'string' && (MODES as readonly string[]).includes(v);
}

function isTheme(v: unknown): v is string {
  return typeof v === 'string' && THEMES.some((t) => t.id === v);
}

/** Lets an app keep the mode a user picked before the shared theme existed. */
export function setLegacyModeKey(key: string): void {
  legacyModeKey = key;
}

export function readPrefs(): ThemePrefs {
  const s = storage();
  let raw: Partial<ThemePrefs> = {};
  try {
    raw = JSON.parse(s?.getItem(STORAGE_KEY) ?? '{}') ?? {};
  } catch {}
  let mode = raw.mode;
  if (!isMode(mode) && legacyModeKey) mode = s?.getItem(legacyModeKey) as Mode | undefined;
  return { mode: isMode(mode) ? mode : 'system', theme: isTheme(raw.theme) ? raw.theme : DEFAULT_THEME };
}

function systemDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveMode(mode: Mode): Resolved {
  return mode === 'dark' || (mode === 'system' && systemDark()) ? 'dark' : 'light';
}

export function applyPrefs(prefs: ThemePrefs, root: HTMLElement = document.documentElement): Resolved {
  const resolved = resolveMode(prefs.mode);
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = prefs.theme;
  root.style.background = `var(--tb-bg, ${BOOT_BACKGROUND[resolved]})`;
  root.style.colorScheme = resolved;
  return resolved;
}

function notify(prefs: ThemePrefs): void {
  const resolved = applyPrefs(prefs);
  for (const l of listeners) l(prefs, resolved);
}

export function setPrefs(patch: Partial<ThemePrefs>): ThemePrefs {
  const next = { ...readPrefs(), ...patch };
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  notify(next);
  return next;
}

export function nextMode(mode: Mode): Mode {
  return MODES[(MODES.indexOf(mode) + 1) % MODES.length]!;
}

let wired = false;

/** Follows OS dark-mode changes and prefs changed in another window of the same origin (desktop shell). */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  if (!wired && typeof window !== 'undefined') {
    wired = true;
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) notify(readPrefs());
    });
    if (typeof matchMedia === 'function') {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        const p = readPrefs();
        if (p.mode === 'system') notify(p);
      });
    }
  }
  return () => listeners.delete(listener);
}

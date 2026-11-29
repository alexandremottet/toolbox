import { BOOT_BACKGROUND, DEFAULT_THEME, STORAGE_KEY } from './themes.ts';

export interface BootOptions {
  /** Older per-app key holding only a mode string ('light' | 'dark' | 'system'), read when no shared prefs exist yet. */
  legacyModeKey?: string;
}

/** Inline script for <head>: applies saved mode + theme before first paint. Self-contained, no imports at runtime. */
export function bootScript(opts: BootOptions = {}): string {
  const cfg = JSON.stringify({
    key: STORAGE_KEY,
    legacy: opts.legacyModeKey ?? null,
    theme: DEFAULT_THEME,
    bg: BOOT_BACKGROUND,
  });
  return `(function(c){try{var p={};try{p=JSON.parse(localStorage.getItem(c.key)||'{}')||{}}catch(e){}
if(!p.mode&&c.legacy){var l=localStorage.getItem(c.legacy);if(l)p.mode=l}
var m=p.mode==='light'||p.mode==='dark'?p.mode:'system';
var d=m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.theme=p.theme||c.theme;
r.style.background='var(--tb-bg,'+(d?c.bg.dark:c.bg.light)+')';r.style.colorScheme=d?'dark':'light'}catch(e){}})(${cfg});`;
}

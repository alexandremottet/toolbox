/** Web vs Tauri desktop shell. Apps stay plain web apps; only these calls differ. */

interface TauriInternals {
  invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}

function tauri(): TauriInternals | undefined {
  return (globalThis as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
}

export function isDesktop(): boolean {
  return tauri() !== undefined;
}

/** window.print() is a no-op in the macOS webview, so the desktop shell exposes a native print command. */
export async function printPage(): Promise<void> {
  const t = tauri();
  if (t) await t.invoke('print_page');
  else window.print();
}

/** `<a download>` is ignored by the macOS webview, so the desktop shell opens a native save dialog. */
export function downloadText(filename: string, text: string, type = 'text/plain'): void {
  const t = tauri();
  if (t) {
    t.invoke('save_text_file', { filename, text }).catch((e: unknown) => console.error('save_text_file failed', e));
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LAUNCHER_PARAM = 'launcher';
const LAUNCHER_KEY = 'toolbox-launcher';

function isTrustedLauncher(url: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === location.origin || u.hostname === 'localhost';
  } catch {
    return false;
  }
}

/** Link to an app that tells it which launcher to come back to. */
export function linkFromLauncher(appHref: string, launcher = location.href): string {
  const url = new URL(appHref, location.href);
  url.searchParams.set(LAUNCHER_PARAM, launcher);
  return url.href;
}

/** The launcher that opened this app, or undefined when the app was opened on its own. */
export function launcherUrl(): string | undefined {
  const params = new URLSearchParams(location.search);
  const fromQuery = params.get(LAUNCHER_PARAM);
  if (fromQuery && isTrustedLauncher(fromQuery)) {
    // Kept per tab so it survives reloads and the app rewriting its own query string.
    try {
      sessionStorage.setItem(LAUNCHER_KEY, fromQuery);
    } catch {}
    params.delete(LAUNCHER_PARAM);
    const query = params.size ? `?${params}` : '';
    history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
    return fromQuery;
  }
  try {
    const saved = sessionStorage.getItem(LAUNCHER_KEY);
    return saved && isTrustedLauncher(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}

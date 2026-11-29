import { useCallback, useEffect, useState } from 'react';
import {
  THEMES,
  MODES,
  applyPrefs,
  nextMode,
  readPrefs,
  resolveMode,
  setPrefs,
  subscribe,
  type Mode,
  type Resolved,
  type ThemePrefs,
} from './index';

export interface UseTheme extends ThemePrefs {
  resolved: Resolved;
  setMode: (mode: Mode) => void;
  setTheme: (theme: string) => void;
  cycleMode: () => void;
}

export function useTheme(): UseTheme {
  const [prefs, setState] = useState<ThemePrefs>(readPrefs);
  const [resolved, setResolved] = useState<Resolved>(() => resolveMode(prefs.mode));
  useEffect(() => {
    setResolved(applyPrefs(readPrefs()));
    return subscribe((p, r) => {
      setState(p);
      setResolved(r);
    });
  }, []);
  const setMode = useCallback((mode: Mode) => void setPrefs({ mode }), []);
  const setTheme = useCallback((theme: string) => void setPrefs({ theme }), []);
  const cycleMode = useCallback(() => void setPrefs({ mode: nextMode(readPrefs().mode) }), []);
  return { ...prefs, resolved, setMode, setTheme, cycleMode };
}

const MODE_LABEL: Record<Mode, string> = { system: 'Auto', light: 'Clair', dark: 'Sombre' };

export function ModeIcon({ mode, className = 'h-4 w-4' }: { mode: Mode; className?: string }) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (mode === 'light')
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  if (mode === 'dark')
    return (
      <svg {...common}>
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}

/** Mode (auto/light/dark) + palette picker, styled with the shared theme utilities. */
export function ThemeSwitcher({ labels = MODE_LABEL }: { labels?: Record<Mode, string> }) {
  const { mode, theme, setMode, setTheme } = useTheme();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="glass-subtle inline-flex p-0.5" role="radiogroup" aria-label="Mode">
        {MODES.map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm transition ${
              mode === m ? 'bg-accent text-accent-fg shadow-sm' : 'text-muted hover:text-fg'
            }`}
          >
            <ModeIcon mode={m} /> {labels[m]}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Palette">
        {THEMES.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={theme === t.id}
            aria-label={t.label}
            title={t.label}
            onClick={() => setTheme(t.id)}
            className={`h-6 w-6 cursor-pointer rounded-full ring-offset-2 ring-offset-bg transition ${
              theme === t.id ? 'ring-2 ring-fg/70' : 'hover:scale-110'
            }`}
            style={{ background: `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]})` }}
          />
        ))}
      </div>
    </div>
  );
}

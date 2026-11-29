import { downloadText, launcherUrl, printPage } from '@toolbox/platform';
import { ModeIcon, ThemeSwitcher, useTheme } from '@toolbox/theme/react';
import { useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { clampValues, defaults, type ParamValues, type Template } from '../sheet/model';
import { SheetSvg } from '../sheet/SheetSvg';
import { TEMPLATES } from './templates';

const LAUNCHER = launcherUrl();

function initialId(): string {
  const id = new URLSearchParams(location.search).get('t');
  return TEMPLATES.some((t) => t.id === id) ? id! : TEMPLATES[0]!.id;
}

export function App() {
  const [id, setId] = useState(initialId);
  const [values, setValues] = useState<Record<string, ParamValues>>({});
  const [showTheme, setShowTheme] = useState(false);
  const { mode, cycleMode } = useTheme();
  const template = TEMPLATES.find((t) => t.id === id)!;
  const raw = values[id] ?? defaults(template);
  const current = clampValues(template, raw);
  const sheets = useMemo(() => template.build(current), [template, JSON.stringify(current)]);

  const select = (t: Template) => {
    setId(t.id);
    history.replaceState(null, '', `?t=${t.id}`);
  };
  const setValue = (key: string, v: number) => setValues((all) => ({ ...all, [id]: { ...raw, [key]: v } }));
  const exportSvg = () =>
    sheets.forEach((s, k) =>
      downloadText(
        `${template.id}${sheets.length > 1 ? `-${k + 1}` : ''}.svg`,
        renderToStaticMarkup(<SheetSvg sheet={s} />),
        'image/svg+xml',
      ),
    );

  return (
    <>
      <div className="no-print mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:flex-row">
        <aside className="flex shrink-0 flex-col gap-4 lg:w-80">
          <header className="flex items-center gap-2">
            {LAUNCHER && (
              <a className="btn px-2" href={LAUNCHER} title="Retour à Toolbox" aria-label="Retour à Toolbox">
                ←
              </a>
            )}
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
            <h1 className="text-lg font-semibold tracking-tight">Patrons</h1>
            <div className="ml-auto flex gap-1.5">
              <button className="btn" onClick={() => setShowTheme((v) => !v)} aria-expanded={showTheme} title="Apparence">
                Apparence
              </button>
              <button className="btn" onClick={cycleMode} aria-label={`Mode : ${mode}`} title={`Mode : ${mode}`}>
                <ModeIcon mode={mode} />
              </button>
            </div>
          </header>
          {showTheme && (
            <div className="glass p-3">
              <ThemeSwitcher />
            </div>
          )}

          <nav className="glass flex flex-col gap-1 p-2" aria-label="Patrons">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                onClick={() => select(t)}
                aria-current={t.id === id}
                className={`cursor-pointer rounded-xl px-3 py-2 text-left transition ${
                  t.id === id ? 'bg-accent/15 ring-1 ring-accent/40' : 'hover:bg-subtle'
                }`}
              >
                <div className="text-sm font-medium">{t.name}</div>
                <div className="text-xs text-muted">{t.description}</div>
              </button>
            ))}
          </nav>

          <section className="glass flex flex-col gap-3 p-4">
            <h2 className="text-sm font-semibold">Paramètres</h2>
            {template.params.map((p) => (
              <label key={p.key} className="flex items-center justify-between gap-3 text-sm">
                <span>{p.label}</span>
                <span className="flex items-center gap-1.5">
                  <input
                    type="number"
                    className="field w-20 text-right"
                    min={p.min}
                    max={p.max}
                    step={p.step ?? 1}
                    value={Number.isFinite(raw[p.key]) ? raw[p.key] : ''}
                    onChange={(e) => setValue(p.key, e.target.valueAsNumber)}
                  />
                  <span className="w-6 text-muted">{p.unit}</span>
                </span>
              </label>
            ))}
            <button className="btn self-start" onClick={() => setValues((all) => ({ ...all, [id]: defaults(template) }))}>
              Valeurs par défaut
            </button>
          </section>

          <section className="glass flex flex-col gap-2 p-4">
            <button className="btn-primary justify-center" onClick={() => void printPage()}>
              Imprimer ({sheets.length} page{sheets.length > 1 ? 's' : ''})
            </button>
            <button className="btn justify-center" onClick={exportSvg}>
              Exporter en SVG
            </button>
            <p className="text-xs text-muted">A4 portrait, marges 0, échelle 100 %. Vérifier la règle de 100 mm sur la feuille imprimée.</p>
          </section>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col items-center gap-6" aria-label="Aperçu">
          {sheets.map((s, k) => (
            <div key={k} className="w-full max-w-[210mm] overflow-hidden rounded-md shadow-xl ring-1 ring-black/10">
              <SheetSvg sheet={s} className="block h-auto w-full" />
            </div>
          ))}
        </main>
      </div>

      <div className="print-only">
        {sheets.map((s, k) => (
          <SheetSvg key={k} sheet={s} className="sheet" />
        ))}
      </div>
    </>
  );
}

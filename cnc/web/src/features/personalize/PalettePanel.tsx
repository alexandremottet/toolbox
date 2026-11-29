import { useState } from 'react';
import { defaultPalette, newId, type Swatch } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { swatchUsage } from './keyState';

/** Palette editor: swatches recolour every key using them; hover or focus a row to outline its keys. */
export function PalettePanel({ onHighlight }: { onHighlight: (codes: ReadonlySet<string> | undefined) => void }) {
  const { data, update } = useData();
  const [confirm, setConfirm] = useState<string | 'reset' | null>(null);
  const usage = swatchUsage(data);
  const setPrefs = (fn: (p: typeof data.prefs) => typeof data.prefs) => update((d) => ({ ...d, prefs: fn(d.prefs) }));
  const patch = (id: string, p: Partial<Swatch>) => setPrefs((pr) => ({ ...pr, palette: pr.palette.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
  const remove = (id: string) =>
    setPrefs((pr) => ({ ...pr, palette: pr.palette.filter((s) => s.id !== id), keySwatch: Object.fromEntries(Object.entries(pr.keySwatch).filter(([, v]) => v !== id)) }));
  const add = () => setPrefs((pr) => ({ ...pr, palette: [...pr.palette, { id: newId(), name: `Couleur ${pr.palette.length + 1}`, color: '#8899aa' }] }));
  const reset = () =>
    setPrefs((pr) => {
      const palette = defaultPalette();
      return { ...pr, palette, keySwatch: Object.fromEntries(Object.entries(pr.keySwatch).filter(([, v]) => palette.some((s) => s.id === v))) };
    });

  return (
    <section className="panel flex flex-col gap-2 p-3 pt-0 md:col-span-2" aria-label="Palette">
      <h2 className="panel-header -mx-3">Palette</h2>
      <p className="text-xs text-c-muted">Une couleur par type d’action : modifiez-en une, toutes les touches qui l’utilisent suivent. Choisissez la couleur d’une touche dans son panneau.</p>
      <ul className="flex flex-col" onMouseLeave={() => onHighlight(undefined)}>
        {usage.map(({ swatch, codes }) => (
          <li
            key={swatch.id}
            className="row flex flex-wrap items-center gap-2 py-1 text-sm"
            data-testid={`swatch-${swatch.id}`}
            onMouseEnter={() => onHighlight(new Set(codes))}
            onFocus={() => onHighlight(new Set(codes))}
            onBlur={() => onHighlight(undefined)}
          >
            <input type="color" className="h-7 w-10 cursor-pointer border border-c-line bg-c-panel2 p-0.5" aria-label={`Couleur ${swatch.name}`} value={swatch.color} onChange={(e) => patch(swatch.id, { color: e.target.value })} />
            <input className="tfield w-40" aria-label={`Nom de la couleur ${swatch.name}`} maxLength={24} value={swatch.name} onChange={(e) => patch(swatch.id, { name: e.target.value.slice(0, 24) })} />
            <span className="flex-1 text-xs text-c-muted">{codes.length === 0 ? 'aucune touche' : `${codes.length} touche${codes.length > 1 ? 's' : ''}`}</span>
            {confirm === swatch.id ? (
              <span className="flex items-center gap-1">
                <span className="text-xs">Supprimer ?</span>
                <button
                  className="tbtn-danger"
                  onClick={() => {
                    remove(swatch.id);
                    setConfirm(null);
                  }}
                >
                  Oui
                </button>
                <button className="tbtn" onClick={() => setConfirm(null)}>
                  Non
                </button>
              </span>
            ) : (
              <button className="tbtn-danger" aria-label={`Supprimer la couleur ${swatch.name}`} onClick={() => setConfirm(swatch.id)}>
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button className="tbtn" onClick={add}>
          Ajouter une couleur
        </button>
        {confirm === 'reset' ? (
          <span className="flex items-center gap-1 text-sm">
            Restaurer la palette par défaut ?
            <button
              className="tbtn-danger"
              onClick={() => {
                reset();
                setConfirm(null);
              }}
            >
              Oui
            </button>
            <button className="tbtn" onClick={() => setConfirm(null)}>
              Non
            </button>
          </span>
        ) : (
          <button className="tbtn" onClick={() => setConfirm('reset')}>
            Palette par défaut
          </button>
        )}
      </div>
    </section>
  );
}

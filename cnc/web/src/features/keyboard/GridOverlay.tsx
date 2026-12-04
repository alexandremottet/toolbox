import { formatNumber, type Fixture, type Vec2 } from '@toolbox/cnc-core';
import type { GridEntry } from './model';

export function GridOverlay({
  grid,
  gridPos,
  fixtures,
  onClose,
}: {
  grid: GridEntry;
  gridPos: Vec2;
  fixtures: Fixture[];
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => onClose()}
      data-testid="grid-overlay"
    >
      <div
        role="dialog"
        aria-label="Origine depuis la grille"
        className="panel w-full max-w-2xl border-2 border-c-accent p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-3xl font-bold">Origine depuis la grille</p>
        <ul className="mt-6 flex flex-col gap-2">
          {(['x', 'y'] as const).map((st) => {
            const active = grid.stage === st;
            const val = st === 'x' ? grid.i : grid.j;
            return (
              <li
                key={st}
                className={`flex items-baseline gap-3 border-l-4 px-3 py-2 ${active ? 'border-l-c-accent bg-c-hl-soft' : 'border-l-transparent'}`}
                aria-current={active}
              >
                <span className="flex-1 text-xl">Trou {st.toUpperCase()}</span>
                <span
                  className={`min-w-28 text-right font-mono text-3xl tabular-nums ${active ? '' : 'text-c-muted'}`}
                  data-testid={active ? 'grid-active' : undefined}
                >
                  {active && grid.buf !== '' ? grid.buf : val}
                  {active && <span className="cnc-caret">▏</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {grid.stage === 'fixture' && (
          <ul className="mt-4 flex flex-col gap-1" aria-label="Équerre" role="listbox">
            {[{ id: '', name: 'Sans équerre' }, ...fixtures].map((f, k) => {
              const sel = k === grid.fix;
              return (
                <li
                  key={f.id}
                  role="option"
                  aria-selected={sel}
                  className={`border-l-4 px-3 py-1.5 text-xl ${sel ? 'border-l-c-accent bg-c-hl-soft font-bold' : 'border-l-transparent text-c-muted'}`}
                >
                  {f.name}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-center font-mono text-base text-c-muted" data-testid="grid-overlay-pos">
          MPos X{formatNumber(gridPos.x)} Y{formatNumber(gridPos.y)}
        </p>
        {grid.error && (
          <p role="alert" className="mt-3 text-lg text-c-alarm">
            {grid.error}
          </p>
        )}
        <p className="mt-6 text-center text-lg text-c-muted">
          {grid.stage === 'fixture' ? '↑/↓ : choisir l’équerre · Entrée : définir l’origine et y aller' : 'Chiffres 0-9 · Entrée : valider'}{' '}
          · Retour : étape précédente · Échap : annuler
        </p>
      </div>
    </div>
  );
}

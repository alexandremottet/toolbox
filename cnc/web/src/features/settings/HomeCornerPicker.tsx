import { cornerSigns, gridCorner, type GridSettings, type HomeCorner } from '@toolbox/cnc-core';

const CORNERS: { id: HomeCorner; label: string; pos: string }[] = [
  { id: 'tl', label: 'arrière gauche', pos: 'left-0 top-0' },
  { id: 'tr', label: 'arrière droit', pos: 'right-0 top-0' },
  { id: 'bl', label: 'avant gauche', pos: 'left-0 bottom-0' },
  { id: 'br', label: 'avant droit', pos: 'right-0 bottom-0' },
];

/** Bed seen from above, front at the bottom: click the corner where the machine homes; hole numbering starts there. */
export function HomeCornerPicker({ grid, onChange }: { grid: GridSettings; onChange: (patch: Partial<GridSettings>) => void }) {
  const corner = gridCorner(grid);
  const { signX, signY } = grid;
  const first = grid.indexBase;
  const at = (col: number, row: number) => ({
    i: signX === 1 ? first + col : first + 2 - col,
    j: signY === 1 ? first + 2 - row : first + row,
  });
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span>Coin du home machine</span>
        <label className="flex items-center gap-1.5 text-xs text-c-muted">
          <input type="checkbox" aria-label="Coin lu sur la machine" checked={grid.cornerFromMachine} onChange={(e) => onChange({ cornerFromMachine: e.target.checked })} />
          Lu sur la machine ($23)
        </label>
      </div>
      <div className="flex items-end gap-3">
        <div className="relative h-36 w-44 shrink-0 border border-c-line bg-c-screen" role="radiogroup" aria-label="Coin du home machine">
          <div className="absolute inset-5 grid grid-cols-3 grid-rows-3 place-items-center font-mono text-[10px] text-c-screen-muted">
            {[0, 1, 2].flatMap((row) =>
              [0, 1, 2].map((col) => {
                const { i, j } = at(col, row);
                const isFirst = i === first && j === first;
                return (
                  <span key={`${col}${row}`} className={isFirst ? 'font-bold text-c-accent' : ''}>
                    {i}·{j}
                  </span>
                );
              }),
            )}
          </div>
          {CORNERS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={corner === c.id}
              aria-label={`Home ${c.label}`}
              title={`Home ${c.label}`}
              className={`absolute ${c.pos} h-5 w-5 border ${corner === c.id ? 'border-c-accent bg-c-accent' : 'border-c-line bg-c-hover hover:border-c-accent'}`}
              onClick={() => onChange({ ...cornerSigns(c.id), cornerFromMachine: false })}
            />
          ))}
          <span className="absolute -bottom-5 left-0 right-0 text-center text-[10px] uppercase tracking-wide text-c-muted">avant (vous)</span>
        </div>
        <p className="text-xs text-c-muted">
          Vue de dessus, X+ à droite, Y+ vers l’arrière. Les trous sont comptés depuis ce coin.{' '}
          {grid.cornerFromMachine ? 'Suivi automatiquement depuis le sens du home de la machine ; cliquez un coin pour le forcer.' : 'Forcé à la main.'}
        </p>
      </div>
    </div>
  );
}

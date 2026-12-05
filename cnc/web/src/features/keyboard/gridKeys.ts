import type { KeyCtx } from './ctx';
import type { GridEntry } from './model';

/** Key handler of the grid origin wizard. */
export function gridKeyHandler(
  { live, say, setGrid }: KeyCtx,
  lastGrid: { current: { i: number; j: number; fixtureId: string | null } | null },
) {
  const applyGrid = async (g: GridEntry) => {
    const { data, exec } = live.current;
    const fixtureId = data.settings.fixtures[g.fix - 1]?.id ?? null;
    const r = await exec({ kind: 'gridHole', i: g.i, j: g.j, fixtureId, mode: 'both' });
    if (!r.ok) return r.text;
    lastGrid.current = { i: g.i, j: g.j, fixtureId };
    say(`Origine trou ${g.i}·${g.j} — déplacement`);
    return null;
  };

  return (e: KeyboardEvent, g: GridEntry) => {
    const { data } = live.current;
    if (e.key === 'Escape') return setGrid(null);
    if (g.stage === 'fixture') {
      const n = data.settings.fixtures.length + 1;
      if (e.key === 'ArrowDown') return setGrid({ ...g, fix: (g.fix + 1) % n, error: undefined });
      if (e.key === 'ArrowUp') return setGrid({ ...g, fix: (g.fix - 1 + n) % n, error: undefined });
      if (e.key === 'Backspace') return setGrid({ ...g, stage: 'y', buf: '', error: undefined });
      if (e.key === 'Enter' && !e.repeat) {
        return void applyGrid(g).then((err) => setGrid(err ? { ...g, error: err } : null));
      }
      return;
    }
    if (/^[0-9]$/.test(e.key)) return setGrid({ ...g, buf: g.buf + e.key, error: undefined });
    if (e.key === 'Backspace') {
      if (g.buf !== '') return setGrid({ ...g, buf: g.buf.slice(0, -1), error: undefined });
      if (g.stage === 'y') return setGrid({ ...g, stage: 'x', error: undefined });
      return;
    }
    if (e.key === 'Enter' && !e.repeat) {
      const v = g.buf === '' ? (g.stage === 'x' ? g.i : g.j) : Number(g.buf);
      return setGrid(
        g.stage === 'x'
          ? { ...g, i: v, stage: 'y', buf: '', error: undefined }
          : { ...g, j: v, stage: 'fixture', buf: '', error: undefined },
      );
    }
  };
}

import { useEffect, useMemo, useRef } from 'react';

interface Props {
  gcode: string;
  lineNodes: (string | undefined)[];
  activeId?: string;
  /** Scrolls to the first active line when this changes. */
  scrollKey?: string;
}

/** Lines shown per block before the rest is folded: a Fichier .nc block may hold hundreds of thousands. */
const BLOCK_LINES = 200;

interface Row {
  text: string;
  node: string | undefined;
  folded?: true;
}

function rowsOf(gcode: string, lineNodes: (string | undefined)[]): Row[] {
  const lines = gcode === '' ? [] : gcode.replace(/\n$/, '').split('\n');
  const rows: Row[] = [];
  let run = 0;
  for (let k = 0; k < lines.length; k++) {
    const node = lineNodes[k];
    run = k > 0 && node === lineNodes[k - 1] ? run + 1 : 0;
    if (run < BLOCK_LINES || node === undefined) rows.push({ text: lines[k]!, node });
    else if (run === BLOCK_LINES) {
      let end = k;
      while (end + 1 < lines.length && lineNodes[end + 1] === node) end++;
      rows.push({ text: `… ${(end - k + 1).toLocaleString('fr-FR')} lignes de plus`, node, folded: true });
    }
  }
  return rows;
}

/** G-code listing; lines of the active block are marked and the first one is scrolled into view. */
export function GcodeView({ gcode, lineNodes, activeId, scrollKey }: Props) {
  const rows = useMemo(() => rowsOf(gcode, lineNodes), [gcode, lineNodes]);
  const first = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    first.current?.scrollIntoView?.({ block: 'nearest' });
  }, [scrollKey]); // eslint-disable-line react-hooks/exhaustive-deps
  let seen = false;
  return (
    <div className="gcode h-full overflow-auto py-1" aria-label="G-code" data-testid="gcode">
      {rows.map((r, k) => {
        const active = activeId !== undefined && r.node === activeId;
        const isFirst = active && !seen;
        if (active) seen = true;
        return (
          <div key={k} className={`gline${r.folded ? ' text-c-muted' : ''}`} data-active={active ? 'true' : undefined} ref={isFirst ? first : undefined}>
            {r.text}
            {'\n'}
          </div>
        );
      })}
    </div>
  );
}

import { useEffect, useRef } from 'react';

interface Props {
  gcode: string;
  lineNodes: (string | undefined)[];
  activeId?: string;
  /** Scrolls to the first active line when this changes. */
  scrollKey?: string;
}

/** G-code listing; lines of the active block are marked and the first one is scrolled into view. */
export function GcodeView({ gcode, lineNodes, activeId, scrollKey }: Props) {
  const lines = gcode === '' ? [] : gcode.replace(/\n$/, '').split('\n');
  const first = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    first.current?.scrollIntoView?.({ block: 'nearest' });
  }, [scrollKey]); // eslint-disable-line react-hooks/exhaustive-deps
  let seen = false;
  return (
    <div className="gcode h-full overflow-auto py-1" aria-label="G-code" data-testid="gcode">
      {lines.map((l, k) => {
        const active = activeId !== undefined && lineNodes[k] === activeId;
        const isFirst = active && !seen;
        if (active) seen = true;
        return (
          <div key={k} className="gline" data-active={active ? 'true' : undefined} ref={isFirst ? first : undefined}>
            {l}
            {'\n'}
          </div>
        );
      })}
    </div>
  );
}

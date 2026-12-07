import { useEffect, useMemo, useState } from 'react';
import { analyzeGcode, sectionAt, segmentsDone, type JobSection, type Vec3 } from '@toolbox/cnc-core';
import { NcViewer } from './index';

interface Props {
  /** The program as streamed. */
  lines: string[];
  sections: JobSection[];
  /** Machine running this program: streamed line reached and real tool position. */
  live?: { line: number; tool: Vec3 | null } | null;
  /** Tool diameter of a file, where it is known. */
  diameterOf?: (name: string) => number | undefined;
}

/** 3D view of a program made of several .nc files, one file at a time: the one running, or the one picked. */
export function SectionsViewer({ lines, sections, live, diameterOf }: Props) {
  const current = live ? sectionAt(sections, live.line) : 0;
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [current, sections]);
  const idx = Math.min(picked ?? current, sections.length - 1);
  const s = sections[idx]!;
  const analysis = useMemo(() => analyzeGcode(lines.slice(s.start, s.start + s.count).join('\n')), [lines, s.start, s.count]);
  const inside = !!live && idx === current && live.line < s.start + s.count;
  const done = !live ? 0 : idx < current ? analysis.path.count : idx > current ? 0 : segmentsDone(analysis.path, Math.max(0, Math.min(live.line - s.start, s.count)));
  const state = (k: number) => (!live ? '' : k < current || (k === current && live.line >= sections[k]!.start + sections[k]!.count) ? ' · fait' : k === current ? ' · en cours' : '');
  return (
    <div className="flex flex-col gap-2" aria-label="Fichiers du programme" role="group">
      <div className="flex flex-wrap items-center gap-1.5">
        {sections.map((x, k) => (
          <button key={`${k}/${x.name}`} className="tbtn" aria-pressed={k === idx} onClick={() => setPicked(k)}>
            {k + 1}. {x.name}
            {state(k)}
          </button>
        ))}
      </div>
      <p className="text-xs text-c-muted" data-testid="section-shown">
        Fichier {idx + 1}/{sections.length} · {s.name}
      </p>
      {analysis.path.count > 0 && (
        <NcViewer
          path={analysis.path}
          toolDiameter={diameterOf?.(s.name) ?? analysis.tools[0]?.diameter ?? 3}
          live={live ? { done, tool: inside ? live.tool : null } : null}
          marks={analysis.marks}
        />
      )}
    </div>
  );
}

import type { ReactNode } from 'react';
import { fmt, type LineStyle, type Shape, type Sheet, type TextTone } from './model';

// Paper output: fixed black-on-white styles, independent of the UI theme.
const LINE: Record<LineStyle, Record<string, string | number>> = {
  part: { fill: '#e6e6e6', stroke: '#000', strokeWidth: 0.35 },
  gusset: { fill: '#cfcfcf', stroke: '#000', strokeWidth: 0.25 },
  limit: { fill: 'none', stroke: '#d00', strokeWidth: 0.4, strokeDasharray: '2 1.2' },
  profile: { fill: 'none', stroke: '#777', strokeWidth: 0.25, strokeDasharray: '0.8 0.8' },
  fold: { fill: 'none', stroke: '#000', strokeWidth: 0.3, strokeDasharray: '3 1 0.6 1' },
  joint: { fill: 'none', stroke: '#888', strokeWidth: 0.15, strokeDasharray: '1 1' },
  thin: { fill: 'none', stroke: '#000', strokeWidth: 0.15 },
};

const TEXT: Record<TextTone, Record<string, string | number>> = {
  normal: { fill: '#000' },
  muted: { fill: '#555' },
  limit: { fill: '#d00' },
  bold: { fill: '#000', fontWeight: 700 },
};

const FONT = 'Helvetica, Arial, sans-serif';
const EXT = { stroke: '#666', strokeWidth: 0.1 };
const DIM = { stroke: '#000', strokeWidth: 0.15, fill: 'none' };

function text(
  key: string | number,
  x: number,
  y: number,
  s: string,
  o: { anchor?: 'start' | 'middle' | 'end'; tone?: TextTone; size?: number; rotate?: boolean } = {},
) {
  return (
    <text
      key={key}
      x={x}
      y={y}
      fontFamily={FONT}
      fontSize={o.size ?? 2.8}
      textAnchor={o.anchor ?? 'start'}
      transform={o.rotate ? `rotate(-90 ${x} ${y})` : undefined}
      {...TEXT[o.tone ?? 'normal']}
    >
      {s}
    </text>
  );
}

function shape(sh: Shape, i: number): ReactNode {
  switch (sh.kind) {
    case 'path':
      return <path key={i} d={sh.d} {...LINE[sh.style]} />;
    case 'rect':
      return <rect key={i} x={sh.x} y={sh.y} width={sh.w} height={sh.h} {...LINE[sh.style]} />;
    case 'line':
      return <line key={i} x1={sh.x1} y1={sh.y1} x2={sh.x2} y2={sh.y2} {...LINE[sh.style]} />;
    case 'hole': {
      const r = sh.d / 2;
      const c = r + 2.8;
      const axis = { stroke: '#000', strokeWidth: 0.12, strokeDasharray: '2 0.6 0.4 0.6' };
      return (
        <g key={i}>
          <circle cx={sh.x} cy={sh.y} r={r} fill="#fff" stroke="#000" strokeWidth={0.3} />
          <line x1={sh.x - c} y1={sh.y} x2={sh.x + c} y2={sh.y} {...axis} />
          <line x1={sh.x} y1={sh.y - c} x2={sh.x} y2={sh.y + c} {...axis} />
          <circle cx={sh.x} cy={sh.y} r={0.35} fill="#000" />
        </g>
      );
    }
    case 'dim': {
      const label = sh.text ?? fmt(Math.abs(sh.b - sh.a));
      const tone = sh.tone ?? 'normal';
      const size = 3.2;
      if (sh.axis === 'h')
        return (
          <g key={i}>
            <line x1={sh.a} y1={sh.from} x2={sh.a} y2={sh.at} {...EXT} />
            <line x1={sh.b} y1={sh.from} x2={sh.b} y2={sh.at} {...EXT} />
            <line x1={sh.a} y1={sh.at} x2={sh.b} y2={sh.at} {...DIM} markerStart="url(#ar)" markerEnd="url(#ar)" />
            {text('t', (sh.a + sh.b) / 2, sh.at - 1, label, { anchor: 'middle', tone, size })}
          </g>
        );
      return (
        <g key={i}>
          <line x1={sh.from} y1={sh.a} x2={sh.at} y2={sh.a} {...EXT} />
          <line x1={sh.from} y1={sh.b} x2={sh.at} y2={sh.b} {...EXT} />
          <line x1={sh.at} y1={sh.a} x2={sh.at} y2={sh.b} {...DIM} markerStart="url(#ar)" markerEnd="url(#ar)" />
          {text('t', sh.at - 1, (sh.a + sh.b) / 2, label, { anchor: 'middle', tone, size, rotate: true })}
        </g>
      );
    }
    case 'leader': {
      const left = sh.x2 < sh.x1;
      return (
        <g key={i}>
          <line x1={sh.x1} y1={sh.y1} x2={sh.x2} y2={sh.y2} {...DIM} />
          {text('t', sh.x2 + (left ? -1 : 1), sh.y2 + 3, sh.text, { anchor: left ? 'end' : 'start', size: 3.2 })}
        </g>
      );
    }
    case 'text':
      return text(i, sh.x, sh.y, sh.text, sh);
  }
}

/** Calibration ruler: must measure exactly 100 mm once printed. */
function Calibration() {
  const x = 15;
  const y = 36;
  return (
    <g>
      <rect x={x} y={y} width={100} height={3} {...LINE.thin} />
      {Array.from({ length: 11 }, (_, k) => (
        <line key={k} x1={x + 10 * k} y1={y} x2={x + 10 * k} y2={y + 5} {...DIM} />
      ))}
      {text('c0', x, y + 9, '0')}
      {text('c1', x + 100, y + 9, '100 mm — doit mesurer exactement 100 mm', { anchor: 'start' })}
    </g>
  );
}

export function SheetSvg({ sheet, className }: { sheet: Sheet; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 210 297"
      width="210mm"
      height="297mm"
      className={className}
      role="img"
      aria-label={sheet.title}
    >
      <defs>
        <marker id="ar" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="2.4" markerHeight="2.4" orient="auto-start-reverse">
          <path d="M0,0 L6,3 L0,6 z" />
        </marker>
      </defs>
      <rect width={210} height={297} fill="#fff" />
      {text('title', 15, 16, sheet.title, { tone: 'bold', size: 5 })}
      {text('scale', 15, 23, 'Échelle 1:1 — imprimer à 100 % / « taille réelle », jamais « ajuster à la page ».')}
      {sheet.intro.slice(0, 2).map((l, k) => text(`i${k}`, 15, 27.5 + 4.5 * k, l))}
      <Calibration />
      {sheet.shapes.map(shape)}
      {sheet.notes.map((n, k) => text(`n${k}`, 15, 240 + 6 * k, `• ${n}`))}
      {sheet.footer && text('footer', 15, 287, sheet.footer, { tone: 'muted' })}
    </svg>
  );
}

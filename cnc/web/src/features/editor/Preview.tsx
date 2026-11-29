import { useMemo } from 'react';
import type { CompileResult, Vec2 } from '@toolbox/cnc-core';

interface Props {
  result: CompileResult;
  activeId?: string;
  onSelect?: (nodeId: string) => void;
}

const same = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

/** 2D (XY) preview of the toolpath with metric grid; the active block is highlighted, the rest dimmed. */
export function Preview({ result, activeId, onSelect }: Props) {
  const box = useMemo(() => {
    const xs: number[] = [0];
    const ys: number[] = [0];
    for (const m of result.moves) xs.push(m.from.x, m.to.x), ys.push(m.from.y, m.to.y);
    for (const h of result.holes) xs.push(h.x), ys.push(h.y);
    for (const pts of Object.values(result.nodePoints)) for (const p of pts) xs.push(p.x), ys.push(p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const span = Math.max(x1 - x0, y1 - y0, 10);
    const pad = span * 0.1;
    return { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad, y1: y1 + pad, span };
  }, [result]);

  const minor = box.span > 300 ? 50 : 10;
  const major = minor * 5;
  const ticks = (a: number, b: number, step: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(a / step) * step; v <= b; v += step) out.push(Math.round(v));
    return out;
  };
  const gx = ticks(box.x0, box.x1, minor);
  const gy = ticks(box.y0, box.y1, minor);
  const fs = box.span * 0.028;
  const r = box.span * 0.012;
  const flat = result.moves.filter((m) => m.from.x !== m.to.x || m.from.y !== m.to.y);
  const sel = activeId !== undefined;
  const pts = (sel ? result.nodePoints[activeId] : undefined) ?? [];
  const pick = (h: Vec2) => {
    const ids = Object.keys(result.nodePoints).filter((id) => result.nodePoints[id]!.some((p) => same(p, h)));
    const id = ids[ids.length - 1];
    if (id) onSelect?.(id);
  };
  const dim = sel ? 0.3 : 1;
  const ordered = [...flat.filter((m) => !sel || m.nodeId !== activeId), ...flat.filter((m) => sel && m.nodeId === activeId)];

  return (
    <svg
      role="img"
      aria-label="Aperçu des déplacements"
      viewBox={`${box.x0} ${-box.y1} ${box.x1 - box.x0} ${box.y1 - box.y0}`}
      className="h-full w-full bg-c-screen"
      preserveAspectRatio="xMidYMid meet"
      fontFamily="ui-monospace, Menlo, monospace"
    >
      <g strokeWidth={1} vectorEffect="non-scaling-stroke" aria-hidden>
        {gx.map((x) => (
          <line key={`x${x}`} x1={x} x2={x} y1={-box.y1} y2={-box.y0} stroke="rgb(255 255 255 / 0.16)" strokeOpacity={x % major === 0 ? 1 : 0.35} vectorEffect="non-scaling-stroke" />
        ))}
        {gy.map((y) => (
          <line key={`y${y}`} x1={box.x0} x2={box.x1} y1={-y} y2={-y} stroke="rgb(255 255 255 / 0.16)" strokeOpacity={y % major === 0 ? 1 : 0.35} vectorEffect="non-scaling-stroke" />
        ))}
        {gx
          .filter((x) => x % major === 0)
          .map((x) => (
            <text key={`tx${x}`} x={x + fs * 0.2} y={-box.y0 - fs * 0.3} fontSize={fs} fill="var(--c-screen-muted)">
              {x}
            </text>
          ))}
        {gy
          .filter((y) => y % major === 0)
          .map((y) => (
            <text key={`ty${y}`} x={box.x0 + fs * 0.3} y={-y - fs * 0.2} fontSize={fs} fill="var(--c-screen-muted)">
              {y}
            </text>
          ))}
      </g>
      <path
        d={`M${-box.span * 0.03} 0H${box.span * 0.03}M0 ${-box.span * 0.03}V${box.span * 0.03}`}
        stroke="var(--c-idle)"
        strokeWidth={2}
        fill="none"
        vectorEffect="non-scaling-stroke"
      >
        <title>Origine pièce</title>
      </path>
      <g fill="none" strokeLinecap="round">
        {ordered.map((m, k) => {
          const active = sel && m.nodeId === activeId;
          const rapid = m.kind === 'rapid';
          return (
            <g key={k} opacity={sel && !active ? dim : 1}>
              {onSelect && m.nodeId && (
                <line
                  x1={m.from.x}
                  y1={-m.from.y}
                  x2={m.to.x}
                  y2={-m.to.y}
                  stroke="transparent"
                  strokeWidth={9}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                  onClick={() => onSelect(m.nodeId!)}
                />
              )}
              <line
                x1={m.from.x}
                y1={-m.from.y}
                x2={m.to.x}
                y2={-m.to.y}
                data-move=""
                data-active={active ? 'true' : undefined}
                stroke={active ? 'var(--c-hl)' : rapid ? '#7d858c' : 'var(--c-run)'}
                strokeWidth={active ? 3 : rapid ? 1 : 1.5}
                strokeDasharray={rapid ? '4 3' : undefined}
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'none' }}
              />
            </g>
          );
        })}
        {result.holes.map((h, k) => (
          <circle
            key={k}
            cx={h.x}
            cy={-h.y}
            r={r}
            stroke="var(--c-run)"
            strokeWidth={1.5}
            opacity={dim}
            vectorEffect="non-scaling-stroke"
            style={{ cursor: onSelect ? 'pointer' : undefined, pointerEvents: 'all' }}
            onClick={() => pick(h)}
          />
        ))}
        {pts.map((p, k) => (
          <g key={`a${k}`} data-active="true" data-point="" style={{ pointerEvents: 'none' }}>
            <circle cx={p.x} cy={-p.y} r={r * 1.25} stroke="var(--c-hl)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" fill="var(--c-hl)" fillOpacity={0.25} />
            <text x={p.x + r * 1.6} y={-p.y - r * 1.2} fontSize={fs} fill="var(--c-hl)" stroke="none" fontWeight={700}>
              {k + 1}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

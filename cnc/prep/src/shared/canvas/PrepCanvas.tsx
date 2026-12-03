import { type Contour, type GaugePiece, type Instance, type Rect, type Screw, instanceBBox, placedContours } from '@toolbox/cnc-stock';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';

export interface CanvasInstance {
  id: string;
  name: string;
  inst: Instance;
  /** Drawn in red (rule broken). */
  bad?: boolean;
  /** Left outside the stock on purpose: drawn dimmed and hatched. */
  parked?: boolean;
}

interface Props {
  instances: CanvasInstance[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, dx: number, dy: number) => void;
  /** Drag preview clamp (overlap blocking); identity when unset. */
  constrainMove?: (id: string, dx: number, dy: number) => { x: number; y: number };
  stock: Rect | null;
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null;
  /** Grid mode: pitch, holes drawn around the stock. */
  pitch: number | null;
  headDiameter: number;
  /** Cutter Ø: band of this width drawn outside every part (and inside its holes); 0 = none. */
  toolDiameter?: number;
  candidates: Screw[];
  disabled: Set<string>;
  onToggleScrew: (s: Screw) => void;
  /** Manual mode: every hole is clickable (adds a screw). */
  allHoles?: boolean;
  /** Screw keys drawn in red. */
  bad?: Set<string>;
  /** Stock draggable by its edge; snap = Shift held or the magnet toggle on. */
  onMoveStock?: (dx: number, dy: number, snap: boolean) => void;
  gauge: GaugePiece[];
  /** Work origin drawn as the red ring (grid mode). */
  origin?: { x: number; y: number };
  /** Bumped by the parent to refit the view. */
  fitKey: string;
}

interface View {
  tx: number;
  ty: number;
  k: number;
}

const path = (cs: Contour[]): string => cs.map((c) => `M${c.map((p) => `${+p.x.toFixed(3)} ${+p.y.toFixed(3)}`).join('L')}Z`).join('');
const MAX_DOTS = 4000;
const STOCK_ID = '\u0000stock';

export function PrepCanvas(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ tx: 40, ty: 400, k: 1 });
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [magnet, setMagnet] = useState(false);
  const pan = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const move = useRef<{ id: string; x: number; y: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const bounds = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    const add = (x0: number, y0: number, x1: number, y1: number) => xs.push(x0, x1) && ys.push(y0, y1);
    if (p.stock) add(p.stock.x, p.stock.y, p.stock.x + p.stock.w, p.stock.y + p.stock.h);
    if (p.bbox) add(p.bbox.minX, p.bbox.minY, p.bbox.maxX, p.bbox.maxY);
    for (const g of p.gauge) add(g.bbox.minX, g.bbox.minY, g.bbox.maxX, g.bbox.maxY);
    if (p.pitch) add(0, 0, 0, 0);
    for (const c of p.instances) if (c.parked) {
      const b = instanceBBox(c.inst);
      add(b.minX, b.minY, b.maxX, b.maxY);
    }
    return xs.length ? { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } : null;
  }, [p.stock, p.bbox, p.gauge, p.pitch, p.instances]);

  const fit = useCallback(() => {
    const el = box.current;
    const w = el?.clientWidth || 800;
    const h = el?.clientHeight || 500;
    if (!bounds) return setView({ tx: 40, ty: h - 40, k: 1 });
    const bw = Math.max(bounds.x1 - bounds.x0, 1);
    const bh = Math.max(bounds.y1 - bounds.y0, 1);
    const k = Math.max(0.05, Math.min((w - 80) / bw, (h - 80) / bh));
    setView({ k, tx: (w - bw * k) / 2 - bounds.x0 * k, ty: (h + bh * k) / 2 + bounds.y0 * k });
  }, [bounds]);

  // Refit when the parent says the content changed meaningfully.
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => fitRef.current(), [p.fitKey]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const v = viewRef.current;
      const k = Math.min(50, Math.max(0.05, v.k * Math.exp(-e.deltaY * 0.0015)));
      setView({ k, tx: px - ((px - v.tx) / v.k) * k, ty: py - ((py - v.ty) / v.k) * k });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const down = (e: RPointerEvent) => {
    pan.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
    p.onSelect(null);
  };
  const instDown = (e: RPointerEvent, id: string) => {
    e.stopPropagation();
    p.onSelect(id);
    move.current = { id, x: e.clientX, y: e.clientY };
    setDrag({ id, dx: 0, dy: 0 });
  };
  const moveEv = (e: RPointerEvent) => {
    if (move.current) {
      const { id } = move.current;
      const dx = (e.clientX - move.current.x) / view.k;
      const dy = -(e.clientY - move.current.y) / view.k;
      const c = id !== STOCK_ID && p.constrainMove ? p.constrainMove(id, dx, dy) : { x: dx, y: dy };
      setDrag({ id, dx: c.x, dy: c.y });
    }
    else if (pan.current) setView({ ...view, tx: pan.current.tx + e.clientX - pan.current.x, ty: pan.current.ty + e.clientY - pan.current.y });
  };
  const stockDown = (e: RPointerEvent) => {
    e.stopPropagation();
    move.current = { id: STOCK_ID, x: e.clientX, y: e.clientY };
    setDrag({ id: STOCK_ID, dx: 0, dy: 0 });
  };
  const up = (e: RPointerEvent) => {
    if (move.current && drag && (drag.dx !== 0 || drag.dy !== 0)) {
      if (drag.id === STOCK_ID) p.onMoveStock?.(drag.dx, drag.dy, magnet || e.shiftKey);
      else p.onMove(drag.id, drag.dx, drag.dy);
    }
    move.current = null;
    pan.current = null;
    setDrag(null);
  };

  const dots = useMemo(() => {
    const s = p.stock ?? (p.allHoles && p.bbox ? { x: p.bbox.minX, y: p.bbox.minY, w: p.bbox.maxX - p.bbox.minX, h: p.bbox.maxY - p.bbox.minY } : null);
    if (!p.pitch || !s) return [];
    const x0 = Math.floor((s.x - p.pitch) / p.pitch);
    const x1 = Math.ceil((s.x + s.w + p.pitch) / p.pitch);
    const y0 = Math.floor((s.y - p.pitch) / p.pitch);
    const y1 = Math.ceil((s.y + s.h + p.pitch) / p.pitch);
    const out: { i: number; j: number }[] = [];
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) if (out.length < MAX_DOTS) out.push({ i, j });
    return out;
  }, [p.pitch, p.stock, p.allHoles, p.bbox]);

  const cand = useMemo(() => new Map(p.candidates.map((s) => [`${s.i},${s.j}`, s])), [p.candidates]);

  return (
    <div ref={box} className="relative h-full min-h-72 w-full overflow-hidden bg-c-canvas" data-testid="canvas">
      <svg className="h-full w-full touch-none select-none" onPointerDown={down} onPointerMove={moveEv} onPointerUp={up} onPointerLeave={up} role="img" aria-label="Plan de la prépa">
        <defs>
          <pattern id="parked-hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={8} stroke="var(--c-muted)" strokeWidth={2} />
          </pattern>
        </defs>
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k} ${-view.k})`}>
          {p.pitch && (
            <>
              {dots.map(({ i, j }) => {
                const key = `${i},${j}`;
                const c = cand.get(key);
                const x = i * p.pitch!;
                const y = j * p.pitch!;
                if (!c && p.allHoles)
                  return (
                    <g key={key} role="button" aria-label={`Trou ${key}`} className="cursor-pointer" onPointerDown={(e) => e.stopPropagation()} onClick={() => p.onToggleScrew({ i, j, x, y })}>
                      <circle cx={x} cy={y} r={Math.max(3, p.headDiameter / 3)} fill="transparent" />
                      <circle cx={x} cy={y} r={1.6} fill="var(--c-dot)" />
                    </g>
                  );
                if (!c) return <circle key={key} cx={x} cy={y} r={1.2} fill="var(--c-dot)" />;
                const off = p.disabled.has(key);
                const bad = p.bad?.has(key) ?? false;
                const ink = bad ? 'var(--c-alarm)' : 'var(--c-accent)';
                return (
                  <g
                    key={key}
                    role="button"
                    aria-label={`Vis ${key}`}
                    aria-pressed={!off}
                    data-bad={bad || undefined}
                    className="cursor-pointer"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => p.onToggleScrew(c)}
                  >
                    <circle cx={x} cy={y} r={p.headDiameter / 2} fill={off ? 'transparent' : bad ? 'var(--c-alarm)' : 'var(--c-accent-soft)'} fillOpacity={bad ? 0.3 : undefined} stroke={ink} strokeWidth={1.5} strokeDasharray={off ? '3 3' : undefined} vectorEffect="non-scaling-stroke" />
                    <circle cx={x} cy={y} r={2} fill={off ? 'var(--c-muted)' : ink} />
                  </g>
                );
              })}
              <circle cx={p.origin?.x ?? 0} cy={p.origin?.y ?? 0} r={4} fill="none" stroke="var(--c-alarm)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </>
          )}
          {p.stock && (
            <rect
              x={p.stock.x}
              y={p.stock.y}
              width={p.stock.w}
              height={p.stock.h}
              fill="var(--c-panel2)"
              fillOpacity={0.55}
              stroke="var(--c-fg)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
              transform={drag && drag.id === STOCK_ID ? `translate(${drag.dx} ${drag.dy})` : undefined}
              data-testid="stock-rect"
            />
          )}
          {p.gauge.map((g) => (
            <g key={g.name} pointerEvents="none" data-testid="gauge-piece">
              <path d={path([g.outline, ...(g.cutouts ?? [])])} fillRule="evenodd" fill="var(--c-run)" fillOpacity={0.3} stroke="var(--c-run)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              {g.holes.map((h, n) => (
                <circle key={n} cx={h.x} cy={h.y} r={h.d / 2} fill="var(--c-panel2)" stroke="var(--c-run)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          ))}
          {p.instances.map((ci) => {
            const sel = ci.id === p.selectedId;
            const d = drag && drag.id === ci.id ? drag : null;
            const contours = placedContours(ci.inst);
            return (
              <g
                key={ci.id}
                role="button"
                aria-label={`Pièce ${ci.name}`}
                aria-pressed={sel}
                data-bad={ci.bad || undefined}
                data-parked={ci.parked || undefined}
                opacity={ci.parked ? 0.6 : undefined}
                transform={d ? `translate(${d.dx} ${d.dy})` : undefined}
                className="cursor-move"
                onPointerDown={(e) => instDown(e, ci.id)}
              >
                {(p.toolDiameter ?? 0) > 0 && (
                  <path d={path(contours)} fill="none" stroke={ci.bad ? 'var(--c-alarm)' : 'var(--c-muted)'} strokeOpacity={0.3} strokeWidth={2 * p.toolDiameter!} strokeLinejoin="round" pointerEvents="none" data-testid="tool-border" />
                )}
                {ci.parked ? (
                  <>
                    <title>hors brut</title>
                    <path d={path(contours)} fillRule="evenodd" fill="url(#parked-hatch)" fillOpacity={0.7} stroke={sel ? 'var(--c-accent)' : 'var(--c-muted)'} strokeWidth={sel ? 2 : 1.25} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
                  </>
                ) : (
                <path d={path(contours)} fillRule="evenodd" fill={ci.bad ? 'var(--c-alarm)' : sel ? 'var(--c-accent-soft)' : 'var(--c-hover)'} fillOpacity={ci.bad ? 0.25 : undefined} stroke={ci.bad ? 'var(--c-alarm)' : sel ? 'var(--c-accent)' : 'var(--c-fg)'} strokeWidth={sel ? 2 : 1.25} vectorEffect="non-scaling-stroke" />
                )}
              </g>
            );
          })}
          {p.stock && p.onMoveStock && (
            <rect
              x={p.stock.x}
              y={p.stock.y}
              width={p.stock.w}
              height={p.stock.h}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              vectorEffect="non-scaling-stroke"
              pointerEvents="stroke"
              className="cursor-move"
              role="button"
              aria-label="Brut (glisser le bord pour déplacer)"
              transform={drag && drag.id === STOCK_ID ? `translate(${drag.dx} ${drag.dy})` : undefined}
              onPointerDown={stockDown}
            />
          )}
          {p.bbox && (
            <rect x={p.bbox.minX} y={p.bbox.minY} width={p.bbox.maxX - p.bbox.minX} height={p.bbox.maxY - p.bbox.minY} fill="none" stroke="var(--c-muted)" strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" data-testid="bbox-rect" />
          )}
          {p.selectedId && (() => {
            const ci = p.instances.find((c) => c.id === p.selectedId);
            if (!ci) return null;
            const b = instanceBBox(ci.inst);
            return <rect x={b.minX} y={b.minY} width={b.maxX - b.minX} height={b.maxY - b.minY} fill="none" stroke="var(--c-accent)" strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" pointerEvents="none" transform={drag && drag.id === ci.id ? `translate(${drag.dx} ${drag.dy})` : undefined} />;
          })()}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex gap-1">
        {p.onMoveStock && (
          <button className="tbtn" aria-pressed={magnet} title="Brut : bords aimantés au demi-pas de la grille (ou Maj pendant le glisser)" onClick={() => setMagnet((m) => !m)}>
            Aimanter à la grille
          </button>
        )}
        <button className="tbtn" onClick={fit} aria-label="Ajuster la vue">
          Ajuster
        </button>
        <button className="tbtn px-2" aria-label="Zoom avant" onClick={() => setView((v) => ({ ...v, k: Math.min(50, v.k * 1.25) }))}>
          +
        </button>
        <button className="tbtn px-2" aria-label="Zoom arrière" onClick={() => setView((v) => ({ ...v, k: Math.max(0.05, v.k / 1.25) }))}>
          −
        </button>
      </div>
    </div>
  );
}

// Locating jig (patron de calage): printed pieces against the stock reference corner, screwed into grid holes outside it.
import { writeDxf } from '../dxf';
import { type BBox, type Contour, type Rect, type Vec2, bboxOf, ccw, contourDistance, distToContour, offsetContour, pointInContour } from '../geometry';
import { type Mesh, type ProfileHole, extrude, to3mf, toStl, translateMesh } from '../mesh';

export type GaugeCorner = 'bl' | 'br' | 'tl' | 'tr';
export type GaugeStyle = 'L' | 'twoStops';

export interface PrinterBed {
  w: number;
  h: number;
}

export interface GaugeOptions {
  pitchX?: number;
  pitchY?: number;
  /** Stock corner the jig locates (front-left by default). */
  corner?: GaugeCorner;
  style?: GaugeStyle;
  thickness?: number;
  /** Through hole Ø; tight, the screws locate the jig. */
  holeDiameter?: number;
  /** Counterbore for the M6 socket head, from the top face. */
  counterboreDiameter?: number;
  counterboreDepth?: number;
  /** Min material around a counterbore, mm. */
  wall?: number;
  /** Relief circle Ø centred on the stock corner, cut from every piece (0 = none). */
  cornerRelief?: number;
  /** Max length covered along each stock edge, mm. */
  maxArm?: number;
  printer?: PrinterBed;
  /** Segments per relief circle. */
  segments?: number;
  /** Support plate under the stock (thin parts with through holes); raises the other pieces above it. */
  support?: SupportOptions;
  /** Already printed jig: its corner hole → stock corner offset and arm lengths replace the ones derived from the stock. */
  fit?: GaugeFit;
}

/** Where a jig sits against the stock it was made for (canonical frame: towards the stock, mm). */
export interface GaugeFit {
  /** Stock reference corner from the jig corner hole, along X and Y. */
  offsetX: number;
  offsetY: number;
  /** Stock edge length covered along X and Y. */
  armX: number;
  armY: number;
}

export interface SupportOptions {
  /** Through-hole contours of the placed parts, grid frame. */
  holes: Contour[];
  thickness: number;
  /** Stock thickness: the locating pieces become support + stock tall. */
  stockThickness: number;
  /** Relief around each through hole, mm. */
  reliefMargin?: number;
  /** Support outline = stock rect inset by this, mm. */
  inset?: number;
  /** Stock screws going through the support: plain holes there, no support screw. */
  passScrews?: Vec2[];
  passDiameter?: number;
  /** Contours the support screws keep `keepOffDistance` + counterbore radius away from (cutter paths). */
  keepOff?: Contour[];
  keepOffDistance?: number;
  /** Max support screws, spread to the corners. */
  maxScrews?: number;
}

export const SUPPORT_DEFAULTS = { reliefMargin: 1, inset: 0.5, passDiameter: 6.5, keepOffDistance: 0, maxScrews: 4 };

export const GAUGE_DEFAULTS: Required<Omit<GaugeOptions, 'support' | 'fit'>> = {
  pitchX: 50,
  pitchY: 50,
  corner: 'bl',
  style: 'L',
  thickness: 12,
  holeDiameter: 6.1,
  counterboreDiameter: 11,
  counterboreDepth: 6.5,
  wall: 3,
  cornerRelief: 6,
  maxArm: Infinity,
  printer: { w: 256, h: 256 },
  segments: 32,
};

export interface GaugePiece {
  name: string;
  /** Counter-clockwise, grid frame (or user frame without grid). */
  outline: Contour;
  holes: ProfileHole[];
  /** Through cut-outs of any shape (support reliefs). */
  cutouts?: Contour[];
  bbox: BBox;
  /** Extrusion height when it differs from the jig thickness. */
  thickness?: number;
}

export interface GaugeResult {
  pieces: GaugePiece[];
  /** Grid column (x) and row (y) of the jig screws; null without grid. */
  holeColumnX: number | null;
  holeRowY: number | null;
  warnings: string[];
}

const EPS = 1e-6;
const fits = (w: number, h: number, p: PrinterBed): boolean => (w <= p.w + EPS && h <= p.h + EPS) || (w <= p.h + EPS && h <= p.w + EPS);
/** Longest piece of width `w` the printer takes. */
const maxLen = (w: number, p: PrinterBed): number => Math.max(w <= p.w + EPS ? p.h : 0, w <= p.h + EPS ? p.w : 0);

const rect = (x0: number, y0: number, x1: number, y1: number): Contour => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

/** Splits [s0, s1] at midpoints between holes into spans ≤ max with ≥ 2 holes; a short tail is dropped. */
function split(s0: number, s1: number, holes: number[], max: number, warnings: string[], what: string): { a: number; b: number; holes: number[] }[] {
  const out: { a: number; b: number; holes: number[] }[] = [];
  let a = s0;
  let k = 0;
  while (k < holes.length) {
    let end = k;
    // Grow while the next cut (midpoint after the hole, or s1) stays within max.
    const cutAfter = (i: number): number => (i + 1 < holes.length ? (holes[i]! + holes[i + 1]!) / 2 : s1);
    while (end + 1 < holes.length && cutAfter(end + 1) - a <= max + EPS) end++;
    let b = cutAfter(end);
    if (b - a > max + EPS) b = a + max;
    const own = holes.slice(k, end + 1).filter((h) => h <= b + EPS);
    if (own.length < 2) {
      warnings.push(`${what} : fin de bras raccourcie (${own.length} vis sur le dernier morceau).`);
      break;
    }
    out.push({ a, b, holes: own });
    a = b;
    k = end + 1;
  }
  return out;
}

/** Grid positions (multiples of pitch) in [lo, hi]. */
function gridIn(lo: number, hi: number, pitch: number): number[] {
  const out: number[] = [];
  for (let i = Math.ceil(lo / pitch - EPS); i * pitch <= hi + EPS; i++) out.push(i * pitch);
  return out;
}

type Opts = Required<Omit<GaugeOptions, 'support' | 'fit'>>;

function piece(name: string, outline: Contour, holes: Vec2[], o: Opts): GaugePiece {
  const ol = ccw(outline);
  return {
    name,
    outline: ol,
    holes: holes.map((h) => ({ x: h.x, y: h.y, d: o.holeDiameter, counterbore: { d: o.counterboreDiameter, depth: o.counterboreDepth } })),
    bbox: bboxOf(ol),
  };
}

/** Arc around the stock corner (sx, sy) from angle a0 to a1; a single point when r = 0. */
function cornerArc(sx: number, sy: number, r: number, a0: number, a1: number, seg: number): Contour {
  if (r <= 0) return [{ x: sx, y: sy }];
  const n = Math.max(3, Math.ceil(seg / 4));
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + (a1 - a0) * (k / n);
    return { x: sx + r * Math.cos(a), y: sy + r * Math.sin(a) };
  });
}

/** L outline with an inner corner relief circle centred on (sx, sy). */
function lOutline(x0: number, y0: number, sx: number, sy: number, cutX: number, cutY: number, relief: number, seg: number): Contour {
  const r = relief / 2;
  const pts: Contour = [{ x: x0, y: y0 }, { x: cutX, y: y0 }, { x: cutX, y: sy }];
  if (r > 0) {
    // Clockwise 270° around the corner, through the material side.
    const n = Math.max(6, Math.ceil((seg * 3) / 4));
    for (let k = 0; k <= n; k++) {
      const a = -((3 * Math.PI) / 2) * (k / n);
      pts.push({ x: sx + r * Math.cos(a), y: sy + r * Math.sin(a) });
    }
  } else pts.push({ x: sx, y: sy });
  pts.push({ x: sx, y: cutY }, { x: x0, y: cutY });
  return pts;
}

/** Mirrors a canonical (front-left) result to the requested corner. */
function mirrorPiece(p: GaugePiece, mx: boolean, my: boolean): GaugePiece {
  const f = (v: Vec2): Vec2 => ({ x: mx ? -v.x : v.x, y: my ? -v.y : v.y });
  const outline = ccw(p.outline.map(f));
  return { ...p, outline, holes: p.holes.map((h) => ({ ...h, ...f(h) })), bbox: bboxOf(outline) };
}

const resolveGauge = (rest: Omit<GaugeOptions, 'support' | 'fit'>): Opts => ({ ...GAUGE_DEFAULTS, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) }) as Opts;

/** Reference corner in the canonical frame (front-left, stock towards +X +Y) and the corner hole the jig takes. */
function cornerHole(stock: Rect, o: Opts): { mx: boolean; my: boolean; sx: number; sy: number; xc: number; yc: number; need: number } {
  const mx = o.corner === 'br' || o.corner === 'tr';
  const my = o.corner === 'tl' || o.corner === 'tr';
  const sx = mx ? -(stock.x + stock.w) : stock.x;
  const sy = my ? -(stock.y + stock.h) : stock.y;
  const need = o.counterboreDiameter / 2 + o.wall;
  return { mx, my, sx, sy, need, xc: Math.floor((sx - need) / o.pitchX + EPS) * o.pitchX, yc: Math.floor((sy - need) / o.pitchY + EPS) * o.pitchY };
}

/** Offset and arms of the jig gridGauge makes for this stock: what defines it once printed. */
export function gaugeFit(stock: Rect, options: Omit<GaugeOptions, 'support' | 'fit'> = {}): GaugeFit {
  const o = resolveGauge(options);
  const c = cornerHole(stock, o);
  return { offsetX: +(c.sx - c.xc).toFixed(6), offsetY: +(c.sy - c.yc).toFixed(6), armX: Math.min(stock.w, o.maxArm), armY: Math.min(stock.h, o.maxArm) };
}

const mm = (v: number): string => `${+v.toFixed(2)}`;

/** Jig for a stock on the grid: pieces outside the stock along the two edges of the reference corner. */
export function gridGauge(stock: Rect, options: GaugeOptions = {}): GaugeResult {
  const { support, fit, ...rest } = options;
  const o = resolveGauge(rest);
  const warnings: string[] = [];
  const c = cornerHole(stock, o);
  const { mx, my, need } = c;
  let { sx, sy, xc, yc } = c;
  let armY = Math.min(stock.h, o.maxArm);
  let armX = Math.min(stock.w, o.maxArm);
  if (fit) {
    // Printed jig: holes on the grid nearest to where it fits, pieces drawn where the jig is, not where the stock is.
    xc = Math.round((sx - fit.offsetX) / o.pitchX) * o.pitchX;
    yc = Math.round((sy - fit.offsetY) / o.pitchY) * o.pitchY;
    const dx = sx - xc - fit.offsetX;
    const dy = sy - yc - fit.offsetY;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) warnings.push(`Brut décalé du patron existant de ${mm(mx ? -dx : dx)} mm en X et ${mm(my ? -dy : dy)} mm en Y.`);
    if (fit.offsetX < need - EPS || fit.offsetY < need - EPS) warnings.push(`Décalage du coin sous ${mm(need)} mm : une vis du patron tombe sous le brut.`);
    sx = xc + fit.offsetX;
    sy = yc + fit.offsetY;
    armX = fit.armX;
    armY = fit.armY;
    if (stock.w < armX - 0.01) warnings.push(`Brut plus court en X (${mm(stock.w)} mm) que le bras du patron (${mm(armX)} mm) : le bras dépasse.`);
    if (stock.h < armY - 0.01) warnings.push(`Brut plus court en Y (${mm(stock.h)} mm) que le bras du patron (${mm(armY)} mm) : le bras dépasse.`);
  }
  if (o.counterboreDepth >= o.thickness - 1) warnings.push('Lamage presque aussi profond que le patron.');
  const x0 = xc - need;
  const y0 = yc - need;
  const pieces: GaugePiece[] = [];
  const bandX = sx - x0;
  const bandY = sy - y0;

  if (o.style === 'twoStops') {
    const lenY = Math.min(armY, maxLen(bandX, o.printer));
    const lenX = Math.min(armX, maxLen(bandY, o.printer));
    const hy = gridIn(sy + need, sy + lenY - need, o.pitchY);
    const hx = gridIn(sx + need, sx + lenX - need, o.pitchX);
    if (hy.length < 2) warnings.push(`Butée X : ${hy.length} vis (2 minimum).`);
    if (hx.length < 2) warnings.push(`Butée Y : ${hx.length} vis (2 minimum).`);
    if (!fits(bandX, lenY, o.printer) || !fits(lenX, bandY, o.printer)) warnings.push('Butée trop grande pour l’imprimante.');
    const r = Math.min(o.cornerRelief / 2, bandX, bandY, lenX, lenY);
    const notchX = cornerArc(sx, sy, r, Math.PI, Math.PI / 2, o.segments);
    const notchY = cornerArc(sx, sy, r, 0, -Math.PI / 2, o.segments);
    pieces.push(piece('Butée X', [{ x: x0, y: sy }, ...notchX, { x: sx, y: sy + lenY }, { x: x0, y: sy + lenY }], hy.map((y) => ({ x: xc, y })), o));
    pieces.push(piece('Butée Y', [{ x: sx, y: y0 }, { x: sx + lenX, y: y0 }, { x: sx + lenX, y: sy }, ...notchY], hx.map((x) => ({ x, y: yc })), o));
  } else {
    const colHoles = gridIn(yc, sy + armY - need, o.pitchY);
    const rowHoles = gridIn(xc, sx + armX - need, o.pitchX);
    // Corner piece: as far along each arm as the printer allows, cut midway between holes.
    const cutOf = (holes: number[], start: number, end: number, max: number): { cut: number; used: number } => {
      let used = 0;
      let cut = start;
      for (let k = 0; k < holes.length; k++) {
        const c = k + 1 < holes.length ? (holes[k]! + holes[k + 1]!) / 2 : end;
        if (c - start > max + EPS) break;
        cut = c;
        used = k + 1;
      }
      return { cut, used };
    };
    let cx = cutOf(rowHoles, x0, sx + armX, o.printer.w);
    let cy = cutOf(colHoles, y0, sy + armY, o.printer.h);
    const swapped = { x: cutOf(rowHoles, x0, sx + armX, o.printer.h), y: cutOf(colHoles, y0, sy + armY, o.printer.w) };
    if (swapped.x.cut - x0 + swapped.y.cut - y0 > cx.cut - x0 + cy.cut - y0 + EPS) {
      cx = swapped.x;
      cy = swapped.y;
    }
    if (cx.cut <= sx + EPS || cy.cut <= sy + EPS) warnings.push('Coin du patron trop petit pour l’imprimante.');
    const cornerHoles = [...rowHoles.slice(0, cx.used).map((x) => ({ x, y: yc })), ...colHoles.slice(1, cy.used).map((y) => ({ x: xc, y }))];
    if (cornerHoles.length < 2) warnings.push(`Coin : ${cornerHoles.length} vis (2 minimum).`);
    pieces.push(piece('Coin', lOutline(x0, y0, sx, sy, cx.cut, cy.cut, o.cornerRelief, o.segments), cornerHoles, o));
    const restY = colHoles.slice(cy.used);
    split(cy.cut, sy + armY, restY, maxLen(bandX, o.printer), warnings, 'Bras X').forEach((s, k) =>
      pieces.push(piece(`Bras X ${k + 1}`, rect(x0, s.a, sx, s.b), s.holes.map((y) => ({ x: xc, y })), o)),
    );
    const restX = rowHoles.slice(cx.used);
    split(cx.cut, sx + armX, restX, maxLen(bandY, o.printer), warnings, 'Bras Y').forEach((s, k) =>
      pieces.push(piece(`Bras Y ${k + 1}`, rect(s.a, y0, s.b, sy), s.holes.map((x) => ({ x, y: yc })), o)),
    );
  }
  let out = pieces.map((p) => (mx || my ? mirrorPiece(p, mx, my) : p));
  if (support) {
    const s = supportPiece(stock, support, o);
    warnings.push(...s.warnings);
    const t = Math.max(o.thickness, support.thickness + support.stockThickness);
    // Counterbores deepen with the raise so the jig keeps its screw length.
    const deeper = (h: ProfileHole): ProfileHole => (h.counterbore ? { ...h, counterbore: { ...h.counterbore, depth: h.counterbore.depth + t - o.thickness } } : h);
    out = [...out.map((p) => ({ ...p, holes: p.holes.map(deeper), thickness: t })), s.piece];
  }
  return { pieces: out, holeColumnX: mx ? -xc : xc, holeRowY: my ? -yc : yc, warnings };
}

const gridIn2 = (r: Rect, px: number, py: number): Vec2[] => gridIn(r.x, r.x + r.w, px).flatMap((x) => gridIn(r.y, r.y + r.h, py).map((y) => ({ x, y })));

/** Support plate: inset stock rect, relief cut-outs around the parts' through holes, counterbored screws on free grid holes. */
export function supportPiece(stock: Rect, s: SupportOptions, o: Opts = GAUGE_DEFAULTS): { piece: GaugePiece; warnings: string[] } {
  const warnings: string[] = [];
  const inset = s.inset ?? SUPPORT_DEFAULTS.inset;
  const margin = s.reliefMargin ?? SUPPORT_DEFAULTS.reliefMargin;
  const r = { x: stock.x + inset, y: stock.y + inset, w: stock.w - 2 * inset, h: stock.h - 2 * inset };
  const outline = rect(r.x, r.y, r.x + r.w, r.y + r.h);
  const inside = (p: Vec2): boolean => p.x > r.x + EPS && p.x < r.x + r.w - EPS && p.y > r.y + EPS && p.y < r.y + r.h - EPS;
  // Close holes share the gap so their reliefs never overlap.
  const cutouts: Contour[] = [];
  s.holes.forEach((h, i) => {
    const gap = Math.min(Infinity, ...s.holes.filter((_, j) => j !== i).map((g) => contourDistance(h, g)));
    const c = offsetContour(h, Math.max(0, Math.min(margin, gap / 2 - 0.05)));
    if (c.every(inside)) cutouts.push(c);
    else warnings.push('Support : un dégagement sort du support, ignoré.');
  });
  const cbr = o.counterboreDiameter / 2;
  const clear = cbr + o.wall;
  const pass = s.passScrews ?? [];
  const keep = s.keepOffDistance ?? SUPPORT_DEFAULTS.keepOffDistance;
  const near = (p: Vec2, q: Vec2): boolean => Math.abs(p.x - q.x) < EPS && Math.abs(p.y - q.y) < EPS;
  const free = gridIn2(r, o.pitchX, o.pitchY).filter(
    (p) =>
      p.x - r.x >= clear - EPS &&
      r.x + r.w - p.x >= clear - EPS &&
      p.y - r.y >= clear - EPS &&
      r.y + r.h - p.y >= clear - EPS &&
      !pass.some((q) => near(p, q)) &&
      cutouts.every((c) => !pointInContour(p, c) && distToContour(p, c) >= clear - EPS) &&
      (s.keepOff ?? []).every((c) => distToContour(p, c) >= cbr + keep - EPS),
  );
  const chosen: Vec2[] = [];
  for (const [cx, cy] of [[r.x, r.y], [r.x + r.w, r.y + r.h], [r.x + r.w, r.y], [r.x, r.y + r.h]] as const) {
    if (chosen.length >= (s.maxScrews ?? SUPPORT_DEFAULTS.maxScrews)) break;
    const best = free.filter((p) => !chosen.includes(p)).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
    if (best) chosen.push(best);
  }
  if (chosen.length < 2) warnings.push(`Support : ${chosen.length} vis (2 minimum), le brider.`);
  if (o.counterboreDepth >= s.thickness - 1) warnings.push('Support : lamage presque aussi profond que le support.');
  const holes: ProfileHole[] = [
    ...chosen.map((h) => ({ x: h.x, y: h.y, d: o.holeDiameter, counterbore: { d: o.counterboreDiameter, depth: o.counterboreDepth } })),
    ...pass.filter(inside).map((h) => ({ x: h.x, y: h.y, d: s.passDiameter ?? SUPPORT_DEFAULTS.passDiameter })),
  ];
  const ol = ccw(outline);
  return { piece: { name: 'Support', outline: ol, holes, cutouts, bbox: bboxOf(ol), thickness: s.thickness }, warnings };
}

export interface FreeGaugeOptions {
  /** Where the jig's inner corner (stock corner) sits relative to the user's reference point. */
  offset?: Vec2;
  corner?: GaugeCorner;
  /** Arm length along each stock edge from the inner corner, mm. */
  armLength?: number;
  /** Band width behind each stock edge, mm. */
  bandWidth?: number;
  thickness?: number;
  cornerRelief?: number;
  printer?: PrinterBed;
  segments?: number;
}

/** Without grid: one screwless L whose inner corner is at reference + offset (held by clamps or an équerre). */
export function freeGauge(reference: Vec2, opts: FreeGaugeOptions = {}): GaugeResult {
  const warnings: string[] = [];
  const band = opts.bandWidth ?? 20;
  const printer = opts.printer ?? GAUGE_DEFAULTS.printer;
  const maxArm = Math.min(printer.w, printer.h) - band;
  let arm = opts.armLength ?? 200;
  if (arm > maxArm + EPS) {
    warnings.push(`Bras ramenés à ${maxArm} mm pour l’imprimante.`);
    arm = maxArm;
  }
  const off = opts.offset ?? { x: 0, y: 0 };
  const corner = opts.corner ?? 'bl';
  const mx = corner === 'br' || corner === 'tr';
  const my = corner === 'tl' || corner === 'tr';
  const c = { x: reference.x + off.x, y: reference.y + off.y };
  // Canonical L at the origin, mirrored, then moved to c.
  const canon = lOutline(-band, -band, 0, 0, arm, arm, opts.cornerRelief ?? GAUGE_DEFAULTS.cornerRelief, opts.segments ?? GAUGE_DEFAULTS.segments);
  const outline = ccw(canon.map((p) => ({ x: c.x + (mx ? -p.x : p.x), y: c.y + (my ? -p.y : p.y) })));
  return { pieces: [{ name: 'Patron', outline, holes: [], bbox: bboxOf(outline) }], holeColumnX: null, holeRowY: null, warnings };
}

/** Piece mesh, moved so its bbox min is at the origin (print bed). */
export function pieceMesh(p: GaugePiece, thickness = GAUGE_DEFAULTS.thickness): Mesh {
  return translateMesh(extrude({ outline: p.outline, holes: p.holes, cutouts: p.cutouts ?? [] }, p.thickness ?? thickness), -p.bbox.minX, -p.bbox.minY);
}

export const pieceStl = (p: GaugePiece, thickness?: number): Uint8Array => toStl(pieceMesh(p, thickness), p.name);

/** One 3MF with every piece as its own object, laid side by side 10 mm apart. */
export function gauge3mf(pieces: GaugePiece[], thickness?: number): Uint8Array {
  let x = 0;
  return to3mf(
    pieces.map((p) => {
      const mesh = translateMesh(pieceMesh(p, thickness), x, 0);
      x += p.bbox.maxX - p.bbox.minX + 10;
      return { name: p.name, mesh };
    }),
  );
}

const layerName = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .toUpperCase() || 'PIECE';

/** R12 DXF in mm, grid frame: one layer per piece (outline, through holes, cut-outs), counterbores on LAMAGES. */
export function gaugeDxf(pieces: GaugePiece[]): string {
  const used = new Set<string>();
  const layers = pieces.map((p, k) => {
    let name = layerName(p.name);
    while (used.has(name)) name = `${layerName(p.name)}_${k + 1}`;
    used.add(name);
    return { name, color: (k % 6) + 1, contours: [p.outline, ...(p.cutouts ?? [])], circles: p.holes.map((h) => ({ c: { x: h.x, y: h.y }, d: h.d })) };
  });
  const cb = pieces.flatMap((p) => p.holes.flatMap((h) => (h.counterbore ? [{ c: { x: h.x, y: h.y }, d: h.counterbore.d }] : [])));
  return writeDxf(cb.length ? [...layers, { name: 'LAMAGES', color: 8, circles: cb }] : layers);
}

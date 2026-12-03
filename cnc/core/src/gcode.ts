// Reads imported G-code (GRBL dialect): toolpath for the 3D view, tools, time estimate and the checks shown before a run.
import { cleanGcodeLine } from './streamer';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Segments as flat arrays: 6 floats per segment (from, to), kind 0 = rapid / 1 = feed, streamed line index. */
export interface Toolpath {
  count: number;
  seg: Float32Array;
  kind: Uint8Array;
  line: Uint32Array;
  /** Estimated seconds from the start to the end of each segment. */
  time: Float32Array;
}

/** Timeline marks: tool changes and pauses, on 0-based streamed lines. */
export interface GcodeMark {
  line: number;
  kind: 'tool' | 'pause';
  label: string;
}

export interface GcodeTool {
  number: number;
  diameter?: number;
  label?: string;
}

export type IssueLevel = 'danger' | 'warning' | 'info';

export interface GcodeIssue {
  level: IssueLevel;
  message: string;
  /** First streamed line (1-based) it applies to. */
  line?: number;
  count: number;
}

export interface GcodeAnalysis {
  /** Lines actually streamed (comments and blanks dropped), as the job counts them. */
  lineCount: number;
  path: Toolpath;
  bounds: { min: Vec3; max: Vec3 } | null;
  /** Bounds of the feed moves only (the cut). */
  cutBounds: { min: Vec3; max: Vec3 } | null;
  tools: GcodeTool[];
  issues: GcodeIssue[];
  /** Estimated duration, seconds (feeds at F, rapids at `rapidRate`). */
  seconds: number;
  /** Fusion setup sheet: comments only, no motion. */
  noCode: boolean;
  marks: GcodeMark[];
}

export interface AnalyzeOptions {
  /** Rapid rate for the estimate, mm/min. */
  rapidRate?: number;
  /** Max chord error of arc segments, mm. */
  arcTolerance?: number;
}

const GRBL_G = new Set(['0', '1', '2', '3', '4', '10', '17', '18', '19', '20', '21', '28', '28.1', '30', '30.1', '38.2', '38.3', '38.4', '38.5', '40', '43.1', '49', '53', '54', '55', '56', '57', '58', '59', '61', '80', '90', '91', '91.1', '92', '92.1', '93', '94']);
const GRBL_M = new Set(['0', '1', '2', '3', '4', '5', '7', '8', '9', '30', '56']);
const WORD = /([A-Z])\s*([+-]?(?:\d+\.?\d*|\.\d+))/g;
const TOOL_COMMENT = /\(\s*T(\d+)\s+D=([\d.]+)([^)]*)\)/i;

const code = (v: number): string => String(Math.round(v * 10) / 10);

class Builder {
  seg: number[] = [];
  kind: number[] = [];
  line: number[] = [];
  time: number[] = [];
  add(a: Vec3, b: Vec3, feed: boolean, line: number, time: number): void {
    if (a.x === b.x && a.y === b.y && a.z === b.z) return;
    this.seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
    this.kind.push(feed ? 1 : 0);
    this.line.push(line);
    this.time.push(time);
  }
  build(): Toolpath {
    return { count: this.kind.length, seg: Float32Array.from(this.seg), kind: Uint8Array.from(this.kind), line: Uint32Array.from(this.line), time: Float32Array.from(this.time) };
  }
}

class Issues {
  private map = new Map<string, GcodeIssue>();
  add(level: IssueLevel, message: string, line?: number): void {
    const cur = this.map.get(message);
    if (cur) cur.count++;
    else this.map.set(message, { level, message, line, count: 1 });
  }
  list(): GcodeIssue[] {
    const rank: Record<IssueLevel, number> = { danger: 0, warning: 1, info: 2 };
    return [...this.map.values()].sort((a, b) => rank[a.level] - rank[b.level] || (a.line ?? 0) - (b.line ?? 0));
  }
}

const grow = (b: { min: Vec3; max: Vec3 } | null, p: Vec3): { min: Vec3; max: Vec3 } =>
  b
    ? { min: { x: Math.min(b.min.x, p.x), y: Math.min(b.min.y, p.y), z: Math.min(b.min.z, p.z) }, max: { x: Math.max(b.max.x, p.x), y: Math.max(b.max.y, p.y), z: Math.max(b.max.z, p.z) } }
    : { min: { ...p }, max: { ...p } };

/** Axes of the arc plane: [first, second, linear]. */
const PLANES: Record<17 | 18 | 19, ['x' | 'y' | 'z', 'x' | 'y' | 'z', 'x' | 'y' | 'z']> = { 17: ['x', 'y', 'z'], 18: ['z', 'x', 'y'], 19: ['y', 'z', 'x'] };
const OFFSET: Record<'x' | 'y' | 'z', 'I' | 'J' | 'K'> = { x: 'I', y: 'J', z: 'K' };

/** Arc points after `from` (end included), split so the chord error stays under `tol`. */
function arcPoints(from: Vec3, to: Vec3, cw: boolean, plane: 17 | 18 | 19, w: Map<string, number>, tol: number): Vec3[] | null {
  const [a, b, l] = PLANES[plane];
  let ca: number;
  let cb: number;
  const r0 = w.get('R');
  if (r0 !== undefined) {
    const dx = to[a] - from[a];
    const dy = to[b] - from[b];
    const d = Math.hypot(dx, dy);
    if (d === 0 || d > 2 * Math.abs(r0) + 1e-6) return null;
    const h = Math.sqrt(Math.max(0, r0 * r0 - (d / 2) ** 2));
    // GRBL: R > 0 takes the short arc, R < 0 the long one.
    const s = (cw ? 1 : -1) * (r0 > 0 ? 1 : -1);
    ca = from[a] + dx / 2 + (s * h * dy) / d;
    cb = from[b] + dy / 2 - (s * h * dx) / d;
  } else {
    ca = from[a] + (w.get(OFFSET[a]) ?? 0);
    cb = from[b] + (w.get(OFFSET[b]) ?? 0);
  }
  const r = Math.hypot(from[a] - ca, from[b] - cb);
  if (!(r > 0)) return null;
  const t0 = Math.atan2(from[b] - cb, from[a] - ca);
  const t1 = Math.atan2(to[b] - cb, to[a] - ca);
  let sweep = cw ? t0 - t1 : t1 - t0;
  if (sweep <= 1e-9) sweep += 2 * Math.PI;
  const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - tol / r)));
  const n = Math.min(720, Math.max(2, Math.ceil(sweep / (step > 0 ? step : 0.1))));
  const out: Vec3[] = [];
  for (let k = 1; k <= n; k++) {
    const f = k / n;
    const t = t0 + (cw ? -1 : 1) * sweep * f;
    const p = { x: 0, y: 0, z: 0 };
    p[a] = ca + r * Math.cos(t);
    p[b] = cb + r * Math.sin(t);
    p[l] = from[l] + (to[l] - from[l]) * f;
    out.push(p);
  }
  out[out.length - 1] = { ...to };
  return out;
}

/** Parses imported G-code: toolpath (work coordinates), tools, estimate and the issues to show before running it. */
export function analyzeGcode(text: string, opts: AnalyzeOptions = {}): GcodeAnalysis {
  const rapidRate = opts.rapidRate ?? 3000;
  const tol = opts.arcTolerance ?? 0.02;
  const issues = new Issues();
  const path = new Builder();
  const tools = new Map<number, GcodeTool>();
  let bounds: GcodeAnalysis['bounds'] = null;
  let cutBounds: GcodeAnalysis['cutBounds'] = null;
  let seconds = 0;

  const st = { motion: 0, plane: 17 as 17 | 18 | 19, inch: false, rel: false, feed: 0, spindle: false, tool: -1, pausedSinceTool: true };
  let pos: Vec3 = { x: 0, y: 0, z: 0 };
  // Start position is wherever the machine stands: the first move only sets it.
  let known = false;
  let n = 0;
  let sawMotion = false;
  let commentOnly = true;
  let warnedNoSpindle = false;
  const marks: GcodeMark[] = [];

  for (const raw of text.split(/\r?\n|\r/)) {
    const tc = raw.match(TOOL_COMMENT);
    if (tc) {
      const num = Number(tc[1]);
      const label = tc[3]!.replace(/^[\s-]+/, '').trim();
      tools.set(num, { number: num, diameter: Number(tc[2]), ...(label ? { label } : {}) });
    }
    const line = cleanGcodeLine(raw);
    if (line === null) continue;
    n++;
    commentOnly = false;
    const words = new Map<string, number>();
    const gs: number[] = [];
    const ms: number[] = [];
    for (const m of line.replace(/\(MSG,[^)]*\)/i, '').toUpperCase().matchAll(WORD)) {
      const v = Number(m[2]);
      if (m[1] === 'G') gs.push(v);
      else if (m[1] === 'M') ms.push(v);
      else words.set(m[1]!, v);
    }
    if (line.startsWith('$')) continue;

    for (const g of gs) {
      const c = code(g);
      if (!GRBL_G.has(c)) issues.add('warning', `Code G${c} non géré par GRBL : la ligne sera refusée.`, n);
      if (c === '10') issues.add('danger', 'G10 modifie l’origine pièce ou les décalages : l’origine posée à la main sera écrasée.', n);
      else if (c === '92' || c === '92.1') issues.add('danger', `G${c} décale l’origine pièce : l’origine posée à la main sera faussée.`, n);
      else if (['55', '56', '57', '58', '59'].includes(c)) issues.add('danger', `G${c} change de repère d’origine (G54 attendu) : le programme ne travaillera pas depuis l’origine posée.`, n);
      else if (c === '28' || c === '30') issues.add('warning', `G${c} renvoie vers une position mémorisée : vérifier qu’elle est sûre.`, n);
      else if (c === '53') issues.add('warning', 'G53 : déplacements en coordonnées machine (non affichés dans la vue).', n);
      else if (c === '20') issues.add('warning', 'Programme en pouces (G20).', n);
      else if (c === '91') issues.add('info', 'Déplacements relatifs (G91) dans le programme.', n);
      if (c === '0' || c === '1' || c === '2' || c === '3' || c === '80' || c.startsWith('38')) st.motion = c.startsWith('38') ? 1 : c === '80' ? -1 : g;
      else if (c === '17' || c === '18' || c === '19') st.plane = g as 17 | 18 | 19;
      else if (c === '20') st.inch = true;
      else if (c === '21') st.inch = false;
      else if (c === '90') st.rel = false;
      else if (c === '91') st.rel = true;
    }
    for (const m of ms) {
      const c = code(m);
      if (!GRBL_M.has(c)) issues.add('warning', c === '6' ? 'M6 (changement d’outil) n’existe pas dans GRBL : la ligne sera refusée.' : `Code M${c} non géré par GRBL : la ligne sera refusée.`, n);
      if (c === '3' || c === '4') st.spindle = true;
      else if (c === '5') st.spindle = false;
      else if (c === '0' || c === '1') {
        st.pausedSinceTool = true;
        marks.push({ line: n - 1, kind: 'pause', label: `M${c}` });
      }
    }
    if (words.has('T')) {
      const t = words.get('T')!;
      if (!tools.has(t)) tools.set(t, { number: t });
      if (st.tool >= 0 && t !== st.tool && !st.pausedSinceTool) issues.add('danger', `Changement d’outil T${st.tool} → T${t} sans pause (M0) : GRBL ne s’arrête pas pour changer la fraise.`, n);
      if (t !== st.tool) {
        st.pausedSinceTool = false;
        marks.push({ line: n - 1, kind: 'tool', label: `T${t}` });
      }
      st.tool = t;
    }
    if (words.has('F')) st.feed = words.get('F')! * (st.inch ? 25.4 : 1);

    const machine = gs.some((g) => code(g) === '53');
    const homeLike = gs.some((g) => ['28', '30', '10', '92'].includes(code(g)));
    const hasAxis = words.has('X') || words.has('Y') || words.has('Z');
    if (!hasAxis || homeLike || st.motion < 0) {
      if (gs.some((g) => code(g) === '28' || code(g) === '30')) known = false;
      continue;
    }
    const k = st.inch ? 25.4 : 1;
    const to: Vec3 = { ...pos };
    for (const a of ['x', 'y', 'z'] as const) {
      const v = words.get(a.toUpperCase());
      if (v !== undefined) to[a] = st.rel ? pos[a] + v * k : v * k;
    }
    if (machine) {
      known = false;
      continue;
    }
    if (!known) {
      pos = to;
      known = true;
      continue;
    }
    sawMotion = true;
    const feed = st.motion !== 0;
    if (feed && !st.spindle && !warnedNoSpindle && to.z < pos.z) {
      warnedNoSpindle = true;
      issues.add('warning', 'Plongée en avance travail sans broche allumée (pas de M3 avant).', n);
    }
    let pts: Vec3[] = [to];
    if (st.motion === 2 || st.motion === 3) {
      const scaled = new Map([...words].map(([key, v]) => [key, 'IJKR'.includes(key) ? v * k : v]));
      const arc = arcPoints(pos, to, st.motion === 2, st.plane, scaled, tol);
      if (arc) pts = arc;
      else issues.add('warning', 'Arc impossible à tracer (rayon ou centre incohérent) : affiché en ligne droite.', n);
    }
    const rate = feed ? st.feed || rapidRate : rapidRate;
    let len = 0;
    let prev = pos;
    for (const p of pts) {
      len += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
      path.add(prev, p, feed, n - 1, seconds + (len / rate) * 60);
      bounds = grow(grow(bounds, prev), p);
      if (feed) cutBounds = grow(grow(cutBounds, prev), p);
      prev = p;
    }
    seconds += (len / rate) * 60;
    pos = to;
  }

  const noCode = !sawMotion && (commentOnly || /DOES NOT CONTAIN NC CODE/i.test(text));
  if (noCode) issues.add('danger', 'Ce fichier ne contient pas de G-code (feuille de réglage Fusion) : importer les fichiers de chaque opération.');
  return { lineCount: n, path: path.build(), bounds, cutBounds, tools: [...tools.values()].sort((a, b) => a.number - b.number), issues: issues.list(), seconds, noCode, marks };
}

/** Segment index reached once `acked` lines are executed (first segment of a later line). */
export function segmentsDone(path: Toolpath, acked: number): number {
  let lo = 0;
  let hi = path.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (path.line[mid]! < acked) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** First segment of the line holding segment `k` (`dir` 0), of the next line (1) or of the previous one (−1); `count` is the end. */
export function snapSegment(path: Toolpath, k: number, dir: -1 | 0 | 1 = 0): number {
  const n = path.count;
  if (n === 0) return 0;
  const lineStart = (i: number): number => {
    while (i > 0 && path.line[i - 1] === path.line[i]) i--;
    return i;
  };
  if (k >= n) return dir < 0 ? lineStart(n - 1) : n;
  const i = lineStart(Math.max(0, Math.floor(k)));
  if (dir > 0) {
    let j = i;
    while (j < n && path.line[j] === path.line[i]) j++;
    return j;
  }
  if (dir < 0) return i > 0 ? lineStart(i - 1) : 0;
  return i;
}

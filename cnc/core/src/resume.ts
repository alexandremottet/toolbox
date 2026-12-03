// Restart a program from a line: replays the modal state up to it as a preamble (GRBL dialect).
import { cleanGcode } from './streamer';
import type { JobInfo } from './types';

export interface ResumeOptions {
  /** Clearance for the move to the start point: work Z in mm, or undefined for `G53 G0 Z<machineZ>`. */
  safeZ?: number;
  /** Machine Z of the clearance when `safeZ` is not given, mm (the jog lift uses −1). */
  machineZ?: number;
  /** Rapid down to this height above the start Z before the slow plunge, mm. */
  approach?: number;
  /** Feed of the last descent, mm/min (capped at the program feed when lower). */
  plungeFeed?: number;
  /** Spindle spin-up wait after M3/M4, seconds. */
  dwell?: number;
}

export interface ResumeState {
  units: 20 | 21;
  distance: 90 | 91;
  plane: 17 | 18 | 19;
  /** 54…59. */
  wcs: number;
  feedMode: 93 | 94;
  /** Modal motion: 0, 1, 2, 3, 80 (38.x counts as 1), -1 before any. */
  motion: number;
  /** Program units per minute, 0 before any F. */
  feed: number;
  speed: number;
  spindle: 3 | 4 | 5;
  mist: boolean;
  flood: boolean;
  tool?: number;
  /** Tool position before the start line, work coordinates in program units; undefined where unknown. */
  pos: { x?: number; y?: number; z?: number };
}

export interface ResumeWarning {
  level: 'danger' | 'warning' | 'info';
  message: string;
}

export interface ResumePlan {
  /** First original cleaned line run (0-based). */
  startLine: number;
  preamble: string[];
  /** Original lines from `startLine` (the first may get its motion code written out). */
  lines: string[];
  /** Preamble then lines, for `job.start`. */
  gcode: string;
  state: ResumeState;
  warnings: ResumeWarning[];
  /** Tool the program expects in the spindle at that line. */
  tool?: number;
  /** Set when the resume is refused: no gcode then. */
  error?: string;
}

const WORD = /([A-Z])\s*([+-]?(?:\d+\.?\d*|\.\d+))/g;
const code = (v: number): string => String(Math.round(v * 10) / 10);
const num = (v: number): string => String(Math.round(v * 10000) / 10000);

interface Parsed {
  gs: string[];
  ms: string[];
  words: Map<string, number>;
}

function parse(line: string): Parsed {
  const gs: string[] = [];
  const ms: string[] = [];
  const words = new Map<string, number>();
  for (const m of line.replace(/\(MSG,[^)]*\)/i, '').toUpperCase().matchAll(WORD)) {
    const v = Number(m[2]);
    if (m[1] === 'G') gs.push(code(v));
    else if (m[1] === 'M') ms.push(code(v));
    else words.set(m[1]!, v);
  }
  return { gs, ms, words };
}

const MOTION = new Set(['0', '1', '2', '3', '80', '38.2', '38.3', '38.4', '38.5']);

/** Modal state and tool position just before cleaned line `upTo`, plus what cannot be replayed. */
export function modalStateAt(lines: string[], upTo: number): { state: ResumeState; warnings: ResumeWarning[]; tools: number[] } {
  const st: ResumeState = { units: 21, distance: 90, plane: 17, wcs: 54, feedMode: 94, motion: -1, feed: 0, speed: 0, spindle: 5, mist: false, flood: false, pos: {} };
  const warnings = new Map<string, ResumeWarning>();
  const warn = (level: ResumeWarning['level'], message: string) => warnings.set(message, { level, message });
  const tools: number[] = [];
  for (const line of lines.slice(0, upTo)) {
    if (line.startsWith('$')) continue;
    const { gs, ms, words } = parse(line);
    let nonModal: string | undefined;
    let machine = false;
    for (const g of gs) {
      if (MOTION.has(g)) st.motion = g.startsWith('38') ? 1 : Number(g);
      else if (g === '17' || g === '18' || g === '19') st.plane = Number(g) as 17 | 18 | 19;
      else if (g === '20' || g === '21') st.units = Number(g) as 20 | 21;
      else if (g === '90' || g === '91') st.distance = Number(g) as 90 | 91;
      else if (g === '93' || g === '94') st.feedMode = Number(g) as 93 | 94;
      else if (['54', '55', '56', '57', '58', '59'].includes(g)) st.wcs = Number(g);
      else if (g === '53') machine = true;
      else if (['4', '10', '28', '30', '92', '92.1', '28.1', '30.1'].includes(g)) nonModal = g;
      if (g.startsWith('38')) warn('warning', 'Palpage (G38) avant la reprise : il n’est pas rejoué, vérifier le Z.');
      if (g === '92') warn('danger', 'G92 avant la reprise : ce décalage n’est pas rejoué.');
      if (g === '10') warn('info', 'G10 avant la reprise : les décalages restent ceux enregistrés dans GRBL.');
    }
    for (const m of ms) {
      if (m === '3' || m === '4' || m === '5') st.spindle = Number(m) as 3 | 4 | 5;
      else if (m === '7') st.mist = true;
      else if (m === '8') st.flood = true;
      else if (m === '9') st.mist = st.flood = false;
      else if (m === '2' || m === '30') {
        st.spindle = 5;
        st.mist = st.flood = false;
      }
    }
    if (words.has('F')) st.feed = words.get('F')!;
    if (words.has('S')) st.speed = words.get('S')!;
    if (words.has('T')) {
      const t = words.get('T')!;
      if (!tools.includes(t)) tools.push(t);
      st.tool = t;
    }
    if (nonModal === '28' || nonModal === '30') {
      st.pos = {};
      continue;
    }
    if (nonModal || st.motion === 80) continue;
    for (const a of ['x', 'y', 'z'] as const) {
      const v = words.get(a.toUpperCase());
      if (v === undefined) continue;
      const cur = st.pos[a];
      if (machine) st.pos[a] = undefined;
      else if (st.distance === 91) st.pos[a] = cur === undefined ? undefined : cur + v;
      else st.pos[a] = v;
    }
  }
  return { state: st, warnings: [...warnings.values()], tools };
}

/** Program line reached by a job (original cleaned lines), resumed jobs included. */
export function jobProgramLine(job: Pick<JobInfo, 'acked' | 'startLine' | 'preamble'>): number {
  return (job.startLine ?? 0) + Math.max(0, job.acked - (job.preamble ?? 0));
}

/** Builds the G-code that restarts `gcode` (text, or its `cleanGcode` lines) at cleaned line `startLine` (0-based). */
export function resumeFrom(gcode: string | string[], startLine: number, opts: ResumeOptions = {}): ResumePlan {
  const all = typeof gcode === 'string' ? cleanGcode(gcode) : gcode;
  const start = Math.max(0, Math.min(Math.floor(startLine), all.length));
  const { state, warnings, tools } = modalStateAt(all, start);
  const rest = all.slice(start);
  const plan: ResumePlan = { startLine: start, preamble: [], lines: rest, gcode: rest.join('\n'), state, warnings, ...(state.tool !== undefined ? { tool: state.tool } : {}) };
  const refuse = (error: string): ResumePlan => ({ ...plan, preamble: [], lines: [], gcode: '', error });
  if (start === 0) return plan;
  if (start >= all.length) return refuse('Aucune ligne après ce point.');
  if (state.distance === 91) return refuse('Reprise impossible en déplacements relatifs (G91) : choisir une ligne en G90.');
  if (state.pos.x === undefined || state.pos.y === undefined) return refuse('Position X Y inconnue à cette ligne (aucun déplacement absolu avant, ou G28/G53) : choisir une ligne plus loin.');

  const inch = state.units === 20;
  const k = inch ? 1 / 25.4 : 1;
  const safeZ = opts.safeZ;
  const machineZ = opts.machineZ ?? -1;
  const approach = (opts.approach ?? 2) * k;
  const dwell = opts.dwell ?? 4;
  const plungeMm = opts.plungeFeed ?? 100;
  const feedMm = state.feedMode === 94 && state.feed > 0 ? state.feed / k : 0;
  const plunge = (feedMm > 0 ? Math.min(plungeMm, feedMm) : plungeMm) * k;
  const { x, y, z } = state.pos;

  const pre: string[] = [];
  if (safeZ === undefined) pre.push('G21 G90', `G53 G0 Z${num(machineZ)}`);
  pre.push(`G${state.units} G${state.plane} G${state.wcs} G90 G94`);
  if (safeZ !== undefined) pre.push(`G0 Z${num(safeZ * k)}`);
  pre.push(`G0 X${num(x)} Y${num(y)}`);
  if (state.spindle !== 5) pre.push(`S${num(state.speed)} M${state.spindle}`, `G4 P${num(dwell)}`);
  else if (state.speed > 0) pre.push(`S${num(state.speed)}`);
  if (state.mist) pre.push('M7');
  if (state.flood) pre.push('M8');
  if (z !== undefined) {
    const top = safeZ !== undefined ? safeZ * k : Infinity;
    if (z + approach < top) pre.push(`G0 Z${num(z + approach)}`);
    pre.push(`G1 Z${num(z)} F${num(plunge)}`);
  } else {
    warnings.push({ level: 'danger', message: 'Z inconnu à cette ligne : la fraise reste en haut, la ligne suivante descendra en direct.' });
  }
  if (state.feedMode === 93) pre.push('G93');
  else if (state.feed > 0) pre.push(`F${num(state.feed)}`);

  const lines = [...rest];
  const motion = state.motion;
  if (motion === 0 || motion === 2 || motion === 3) {
    const i = lines.findIndex((l) => {
      const p = parse(l);
      return p.gs.some((g) => MOTION.has(g)) || p.words.has('X') || p.words.has('Y') || p.words.has('Z');
    });
    if (i >= 0 && !parse(lines[i]!).gs.some((g) => MOTION.has(g))) lines[i] = `G${motion} ${lines[i]}`;
  }

  if (state.spindle === 5) warnings.push({ level: 'warning', message: 'La broche n’est pas allumée à cette ligne (avant le premier M3, ou après un M5).' });
  if (state.tool !== undefined) warnings.push({ level: 'info', message: `Outil attendu dans la broche : T${state.tool}${tools.length > 1 ? ` (le programme a changé d’outil avant : ${tools.map((t) => `T${t}`).join(' → ')})` : ''}.` });
  if (state.wcs !== 54) warnings.push({ level: 'warning', message: `Repère G${state.wcs} actif à cette ligne.` });
  if (state.feedMode === 93) warnings.push({ level: 'warning', message: 'Avance en temps inverse (G93) : chaque ligne porte son F.' });
  if (state.motion === 2 || state.motion === 3) warnings.push({ level: 'info', message: `Reprise au milieu d’une suite d’arcs (G${state.motion}) : l’arc repart du point de la ligne précédente.` });

  return { ...plan, preamble: pre, lines, gcode: [...pre, ...lines].join('\n'), warnings };
}

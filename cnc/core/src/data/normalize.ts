import { FORMULA_MAX_LENGTH, isParamKey, parseNumberLiteral } from '../formula';
import { NODE_SPECS, defaultNodeData, isNodeType } from '../nodes';
import { keyActionSpec, normalizeAction } from '../actions';
import { defaultKeymap } from '../keys';
import { OPTION_KEYS } from '../options';
import type {
  CncData,
  Fixture,
  GraphEdge,
  GraphNode,
  Id,
  KeyBinding,
  KeyDisplay,
  MachineHome,
  MachineOptions,
  MachineSettings,
  Numeric,
  PointingMeta,
  Prefs,
  Project,
  Swatch,
  Template,
  TemplateGraph,
  TemplateOrigin,
  TemplateParam,
  Vec2,
} from '../types';
import { DEFAULT_HIGHLIGHT, defaultPalette, defaultSettings } from './defaults';

/* ---------- normalization ---------- */

type Obj = Record<string, unknown>;

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function toNum(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
}
const num = (v: unknown, d: number): number => toNum(v) ?? d;
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const id = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

/** Stored numeric field: finite number, or a non-empty formula string; undefined when invalid. */
function numeric(v: unknown): Numeric | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t === '' || t.length > FORMULA_MAX_LENGTH) return undefined;
  return parseNumberLiteral(t) ?? t;
}

function vec2(v: unknown): Vec2 | undefined {
  if (!isObj(v)) return undefined;
  const x = toNum(v.x);
  const y = toNum(v.y);
  return x === undefined || y === undefined ? undefined : { x, y };
}

function machineHome(v: unknown): { machineHome?: MachineHome } {
  const p = vec2(v);
  if (!p || !isObj(v)) return {};
  const z = toNum(v.z);
  return { machineHome: { ...p, ...(z === undefined ? {} : { z }), measured: v.measured === true } };
}

/** Data saved before the jog mode existed gets its default key, unless that key is already taken. */
function withJogModeKey(keymap: KeyBinding[], beforeJogMode: boolean): KeyBinding[] {
  if (!beforeJogMode || keymap.some((b) => b.action.kind === 'jogMode')) return keymap;
  const def = defaultKeymap().find((b) => b.action.kind === 'jogMode')!;
  return keymap.some((b) => b.code === def.code) ? keymap : [...keymap, def];
}

/** Before the home reference, origin was raw MPos: kept aside (unless never set) and converted by migrateGrid. */
function legacyOrigin(g: Record<string, unknown>): { legacyMposOrigin?: Vec2 } {
  const kept = vec2(g.legacyMposOrigin);
  if (kept) return { legacyMposOrigin: kept };
  if (g.reference !== undefined) return {};
  const old = vec2({ x: g.originX, y: g.originY });
  return old && (old.x !== 0 || old.y !== 0) ? { legacyMposOrigin: old } : {};
}

function normalizeSettings(raw: unknown): MachineSettings {
  const d = defaultSettings();
  const r = obj(raw);
  const g = obj(r.grid);
  const p = obj(r.probe);
  const j = obj(r.jog);
  const sign = (v: unknown, def: 1 | -1): 1 | -1 => (v === 1 || v === -1 ? v : def);
  const fixtures = Array.isArray(r.fixtures)
    ? r.fixtures.flatMap((f): Fixture[] => {
        const fid = isObj(f) ? id(f.id) : undefined;
        if (!isObj(f) || !fid) return [];
        const zero = vec2(f.zero);
        return [
          { id: fid, number: num(f.number, 0), name: str(f.name, ''), dx: num(f.dx, 0), dy: num(f.dy, 0), ...(zero ? { zero } : {}) },
        ];
      })
    : d.fixtures;
  const steps = Array.isArray(j.steps) ? j.steps.flatMap((s) => (toNum(s) === undefined ? [] : [toNum(s)!])) : d.jog.steps;
  return {
    grid: {
      reference: g.reference === 'mpos' || g.reference === 'home' ? g.reference : d.grid.reference,
      cornerFromMachine: typeof g.cornerFromMachine === 'boolean' ? g.cornerFromMachine : d.grid.cornerFromMachine,
      pitchX: num(g.pitchX, d.grid.pitchX),
      pitchY: num(g.pitchY, d.grid.pitchY),
      originX: num(g.originX, d.grid.originX),
      originY: num(g.originY, d.grid.originY),
      signX: sign(g.signX, d.grid.signX),
      signY: sign(g.signY, d.grid.signY),
      indexBase: g.indexBase === 0 || g.indexBase === 1 ? g.indexBase : d.grid.indexBase,
      thread: str(g.thread, d.grid.thread),
      ...legacyOrigin(g),
    },
    ...machineHome(r.machineHome),
    machineCoords: r.machineCoords === 'home' || r.machineCoords === 'grbl' ? r.machineCoords : d.machineCoords,
    fixtures,
    probe: {
      plateThickness: num(p.plateThickness, d.probe.plateThickness),
      maxTravel: num(p.maxTravel, d.probe.maxTravel),
      feedFast: num(p.feedFast, d.probe.feedFast),
      feedSlow: num(p.feedSlow, d.probe.feedSlow),
      retract: num(p.retract, d.probe.retract),
    },
    jog: { steps, feedXY: num(j.feedXY, d.jog.feedXY), feedZ: num(j.feedZ, d.jog.feedZ), continuous: j.continuous === true },
    safeZ: num(r.safeZ, d.safeZ),
    baud: num(r.baud, d.baud),
    keymap: Array.isArray(r.keymap)
      ? withJogModeKey(
          r.keymap.flatMap((b) => normalizeBinding(b) ?? []),
          j.continuous === undefined,
        )
      : d.keymap,
    options: { ...d.options, ...optionOverrides(r.options) },
  };
}

/** Boolean options only; anything else is dropped. */
function optionOverrides(raw: unknown): Partial<MachineOptions> {
  const r = obj(raw);
  return Object.fromEntries(OPTION_KEYS.filter((k) => typeof r[k] === 'boolean').map((k) => [k, r[k]]));
}

function normalizeBinding(raw: unknown): KeyBinding | undefined {
  if (!isObj(raw)) return undefined;
  const bid = id(raw.id);
  const code = id(raw.code);
  const action = normalizeAction(raw.action);
  if (!bid || !code || !action) return undefined;
  const spec = keyActionSpec(action.kind);
  return {
    id: bid,
    code,
    label: str(raw.label, code),
    ctrl: bool(raw.ctrl, false),
    shift: bool(raw.shift, false),
    alt: bool(raw.alt, false),
    meta: bool(raw.meta, false),
    action,
    confirm: spec.confirmAllowed && bool(raw.confirm, spec.confirmDefault),
  };
}

function normalizePrefs(raw: unknown): Prefs {
  const r = obj(raw);
  const highlight = typeof r.highlight === 'string' && /^#[0-9a-f]{6}$/i.test(r.highlight) ? r.highlight.toLowerCase() : DEFAULT_HIGHLIGHT;
  const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const keyColors: Record<string, string> = {};
  if (r.keyColors && typeof r.keyColors === 'object')
    for (const [code, c] of Object.entries(r.keyColors as Record<string, unknown>))
      if (/^[A-Za-z0-9]{1,32}$/.test(code) && hex(c)) keyColors[code] = c.toLowerCase();
  const st = (r.sticker ?? {}) as Record<string, unknown>;
  const mm = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 5 && v <= 40 ? v : d);
  const isDisplay = (v: unknown): v is KeyDisplay => v === 'text' || v === 'icon' || v === 'both';
  const keyLabels: Prefs['keyLabels'] = {};
  if (r.keyLabels && typeof r.keyLabels === 'object')
    for (const [code, raw] of Object.entries(r.keyLabels as Record<string, unknown>)) {
      if (!/^[A-Za-z0-9]{1,32}$/.test(code) || !raw || typeof raw !== 'object') continue;
      const o = raw as Record<string, unknown>;
      const text = typeof o.text === 'string' ? o.text.trim().slice(0, 16) : '';
      const entry: Prefs['keyLabels'][string] = {};
      if (text) entry.text = text;
      if (isDisplay(o.display)) entry.display = o.display;
      if (entry.text !== undefined || entry.display !== undefined) keyLabels[code] = entry;
    }
  const palette: Swatch[] = [];
  if (Array.isArray(r.palette)) {
    for (const raw of r.palette as unknown[]) {
      const o = (raw ?? {}) as Record<string, unknown>;
      if (typeof o.id !== 'string' || !o.id || palette.some((p) => p.id === o.id) || !hex(o.color)) continue;
      palette.push({
        id: o.id,
        name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 24) : 'Couleur',
        color: o.color.toLowerCase(),
      });
    }
  } else palette.push(...defaultPalette());
  const keySwatch: Record<string, string> = {};
  if (r.keySwatch && typeof r.keySwatch === 'object')
    for (const [code, id] of Object.entries(r.keySwatch as Record<string, unknown>))
      if (/^[A-Za-z0-9]{1,32}$/.test(code) && palette.some((p) => p.id === id)) keySwatch[code] = id as string;
  return {
    highlight,
    keyColors,
    palette,
    keySwatch,
    sticker: { w: mm(st.w, 10), h: mm(st.h, 10) },
    keyDisplay: isDisplay(r.keyDisplay) ? r.keyDisplay : 'both',
    keyLabels,
  };
}

function normalizeNode(raw: unknown): GraphNode | undefined {
  if (!isObj(raw) || !isNodeType(raw.type)) return undefined;
  const nid = id(raw.id);
  if (!nid) return undefined;
  const type = raw.type;
  const defaults = defaultNodeData(type) as Obj;
  const src = obj(raw.data);
  const data: Obj = {};
  for (const field of NODE_SPECS[type].fields) {
    const v = src[field.key];
    const def = defaults[field.key];
    switch (field.kind) {
      case 'number':
        data[field.key] = numeric(v) ?? def;
        break;
      case 'nullableNumber':
        data[field.key] = v === null ? null : (numeric(v) ?? def);
        break;
      case 'text':
      case 'file':
        data[field.key] = str(v, def as string);
        break;
      case 'bool':
        data[field.key] = bool(v, def as boolean);
        break;
      case 'select':
        data[field.key] = field.options?.some((o) => o.value === v) ? v : def;
        break;
      case 'points':
        data[field.key] = Array.isArray(v) ? v.flatMap((p) => numericPoint(p) ?? []) : def;
        break;
    }
  }
  return { id: nid, type, position: vec2(raw.position) ?? { x: 0, y: 0 }, data } as GraphNode;
}

function numericPoint(v: unknown): { x: Numeric; y: Numeric } | undefined {
  if (!isObj(v)) return undefined;
  const x = numeric(v.x);
  const y = numeric(v.y);
  return x === undefined || y === undefined ? undefined : { x, y };
}

/** Valid params only: identifier key (unique), finite default, finite min ≤ max. */
function normalizeParams(raw: unknown): TemplateParam[] {
  const out: TemplateParam[] = [];
  for (const p of arr(raw)) {
    if (!isObj(p) || typeof p.key !== 'string' || !isParamKey(p.key) || out.some((o) => o.key === p.key)) continue;
    const def = toNum(p.default);
    const min = p.min === undefined || p.min === null ? undefined : toNum(p.min);
    const max = p.max === undefined || p.max === null ? undefined : toNum(p.max);
    if (def === undefined) continue;
    if ((p.min != null && min === undefined) || (p.max != null && max === undefined)) continue;
    if (min !== undefined && max !== undefined && min > max) continue;
    const param: TemplateParam = { key: p.key, label: str(p.label, p.key), default: def };
    if (min !== undefined) param.min = min;
    if (max !== undefined) param.max = max;
    out.push(param);
  }
  return out;
}

function normalizeGraph(raw: unknown): TemplateGraph {
  const r = obj(raw);
  const nodes = arr(r.nodes).flatMap((n) => normalizeNode(n) ?? []);
  const known = new Set(nodes.map((n) => n.id));
  const edges = arr(r.edges).flatMap((e): GraphEdge[] => {
    if (!isObj(e)) return [];
    const eid = id(e.id);
    const source = id(e.source);
    const target = id(e.target);
    if (!eid || !source || !target || !known.has(source) || !known.has(target)) return [];
    return [{ id: eid, source, target }];
  });
  return { nodes, edges };
}

function normalizeOrigin(raw: unknown): TemplateOrigin | undefined {
  if (!isObj(raw) || raw.app !== 'prep') return undefined;
  const projectId = id(raw.projectId);
  const generatedAt = toNum(raw.generatedAt);
  if (!projectId || generatedAt === undefined) return undefined;
  return { app: 'prep', projectId, projectName: str(raw.projectName, ''), generatedAt, sourceKey: str(raw.sourceKey, '') };
}

const MAX_SCREWS = 10000;

/** Valid pointing meta or undefined: finite numbers, non-negative stock size, positive pitch. */
export function normalizePointingMeta(raw: unknown): PointingMeta | undefined {
  if (!isObj(raw)) return undefined;
  const ref = obj(raw.refHole);
  const i = toNum(ref.i);
  const j = toNum(ref.j);
  const thickness = toNum(raw.thickness);
  const pitch = toNum(raw.pitch);
  const st = obj(raw.stock);
  const [x, y, w, h] = [st.x, st.y, st.w, st.h].map(toNum);
  if (i === undefined || j === undefined || thickness === undefined || pitch === undefined || pitch <= 0) return undefined;
  if (x === undefined || y === undefined || w === undefined || h === undefined || w < 0 || h < 0) return undefined;
  if (!Array.isArray(raw.screws) || raw.screws.length > MAX_SCREWS) return undefined;
  const screws = raw.screws.flatMap((p) => vec2(p) ?? []);
  const workZero = vec2(raw.workZero);
  return {
    refHole: { i: Math.round(i), j: Math.round(j) },
    thickness,
    stock: { x, y, w, h },
    screws,
    pitch,
    ...(workZero ? { workZero } : {}),
  };
}

export function normalizeTemplate(raw: unknown): Template | undefined {
  if (!isObj(raw)) return undefined;
  const tid = id(raw.id);
  if (!tid) return undefined;
  const origin = normalizeOrigin(raw.origin);
  const importedAt = toNum(raw.importedAt);
  return {
    id: tid,
    name: str(raw.name, 'Sans nom'),
    description: str(raw.description, ''),
    graph: normalizeGraph(raw.graph),
    params: normalizeParams(raw.params),
    updatedAt: num(raw.updatedAt, Date.now()),
    ...(raw.kind === 'pointing' ? { kind: 'pointing' as const } : {}),
    ...(origin ? { origin } : {}),
    ...(typeof raw.importedAt === 'number' && importedAt !== undefined ? { importedAt } : {}),
  };
}

/** Pointings: unique ids, kind forced; meta kept only for listed, valid entries. */
function normalizePointings(rawList: unknown, rawMeta: unknown): Pick<CncData, 'pointings' | 'pointingMeta'> {
  const pointings: Template[] = [];
  for (const r of arr(rawList)) {
    const t = normalizeTemplate(r);
    if (t && t.id !== '__proto__' && !pointings.some((p) => p.id === t.id)) pointings.push({ ...t, kind: 'pointing' });
  }
  const pointingMeta: Record<string, PointingMeta> = {};
  const metaSrc = obj(rawMeta);
  for (const t of pointings) {
    const m =
      t.id !== '__proto__' && Object.prototype.hasOwnProperty.call(metaSrc, t.id) ? normalizePointingMeta(metaSrc[t.id]) : undefined;
    if (m) pointingMeta[t.id] = m;
  }
  return { pointings, pointingMeta };
}

/** Attached .nc names, kept only for listed pointings; duplicates and blanks dropped. */
function normalizeJobFiles(raw: unknown, pointings: Template[]): Record<Id, string[]> {
  const src = obj(raw);
  const out: Record<Id, string[]> = {};
  for (const t of pointings) {
    if (t.id === '__proto__' || !Object.prototype.hasOwnProperty.call(src, t.id)) continue;
    const names = [...new Set(arr(src[t.id]).filter((n): n is string => typeof n === 'string' && n.trim() !== ''))];
    if (names.length) out[t.id] = names;
  }
  return out;
}

export function normalizeProject(raw: unknown): Project | undefined {
  if (!isObj(raw)) return undefined;
  const pid = id(raw.id);
  if (!pid) return undefined;
  const now = Date.now();
  return {
    id: pid,
    name: str(raw.name, 'Sans nom'),
    notes: str(raw.notes, ''),
    templates: arr(raw.templates).flatMap((t) => normalizeTemplate(t) ?? []),
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    ...(Object.keys(optionOverrides(raw.options)).length ? { options: optionOverrides(raw.options) } : {}),
  };
}

/** Validates untrusted data (import, remote); throws a French Error when unusable. */
export function normalizeData(raw: unknown): CncData {
  if (!isObj(raw)) throw new Error('Données CNC invalides : objet attendu.');
  if (raw.version !== 1) throw new Error('Données CNC invalides : version non prise en charge.');
  return {
    version: 1,
    settings: normalizeSettings(raw.settings),
    prefs: normalizePrefs(raw.prefs),
    library: arr(raw.library).flatMap((t) => normalizeTemplate(t) ?? []),
    projects: arr(raw.projects).flatMap((p) => normalizeProject(p) ?? []),
    ...pointingsWithFiles(raw),
  };
}

function pointingsWithFiles(raw: Record<string, unknown>): Pick<CncData, 'pointings' | 'pointingMeta' | 'jobFiles'> {
  const p = normalizePointings(raw.pointings, raw.pointingMeta);
  return { ...p, jobFiles: normalizeJobFiles(raw.jobFiles, p.pointings) };
}

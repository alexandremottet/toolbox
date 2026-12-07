// Template graph → GRBL 1.1 G-code (no canned cycles), plus preview moves.
import { formatNumber as f, gcodeComment, gcodeMessage } from './format';
import { FormulaError, builtinScope, paramValues, resolveNumeric } from './formula';
import { PROBE_PLACE_MESSAGE, PROBE_REMOVE_MESSAGE, homeCommands, probeZCommands } from './grbl';
import { gridHomeMissing, setWorkOriginXYCommands, workOriginFromGrid } from './grid';
import { NODE_SPECS } from './nodes';
import { cleanGcodeLine } from './streamer';
import type {
  CompileResult,
  GraphNode,
  Id,
  Issue,
  JobSection,
  MachineSettings,
  Move,
  NcInclude,
  Numeric,
  NodeType,
  ResolvedNodeDataMap,
  TemplateGraph,
  TemplateParam,
  Vec2,
} from './types';

export interface CompileOptions {
  params?: TemplateParam[];
  values?: Record<string, number>;
  /** Imported files the Fichier .nc blocks may run, by name. */
  files?: Record<string, NcInclude>;
}

type ResolvedNode = {
  [K in NodeType]: { id: Id; type: K; position: Vec2; data: ResolvedNodeDataMap[K] };
}[NodeType];

/** Integer fields per node type, with their minimum. */
const INT_FIELDS: Partial<Record<NodeType, [string, number][]>> = {
  holeGrid: [['countX', 1], ['countY', 1]],
  gridOrigin: [['holeX', -1e9], ['holeY', -1e9], ['fixture', 0]],
  fixture: [['fixture', 0]],
};

/** Resolves every numeric field; pushes `Label : message` errors on failure. */
function resolveNode(node: GraphNode, scope: Record<string, number>, errors: Issue[]): ResolvedNode | undefined {
  const src = node.data as Record<string, unknown>;
  const data: Record<string, unknown> = { ...src };
  let ok = true;
  const fail = (label: string, message: string): void => {
    errors.push({ nodeId: node.id, message: `${label} : ${message}` });
    ok = false;
  };
  const one = (v: Numeric, label: string): number => {
    try {
      return resolveNumeric(v, scope);
    } catch (e) {
      fail(label, e instanceof FormulaError ? e.message : 'formule invalide');
      return NaN;
    }
  };
  for (const field of NODE_SPECS[node.type].fields) {
    const v = src[field.key];
    if (field.kind === 'number') data[field.key] = one(v as Numeric, field.label);
    else if (field.kind === 'nullableNumber') data[field.key] = v === null ? null : one(v as Numeric, field.label);
    else if (field.kind === 'points') {
      const pts = v as { x: Numeric; y: Numeric }[];
      data[field.key] = pts.map((p) => ({ x: one(p.x, field.label), y: one(p.y, field.label) }));
    }
  }
  const ints = INT_FIELDS[node.type];
  if (ok && ints) {
    for (const [key, min] of ints) {
      const n = data[key] as number;
      const r = Math.round(n);
      if (Math.abs(n - r) > 1e-9 || r < min) {
        const label = NODE_SPECS[node.type].fields.find((f) => f.key === key)!.label;
        fail(label, `doit être un entier ≥ ${min}`);
      } else data[key] = r;
    }
  }
  return ok ? ({ ...node, data } as ResolvedNode) : undefined;
}

/** Holes of a grid node in work coords, serpentine order (alternating per emitted row). */
export function holeGridPoints(g: ResolvedNodeDataMap['holeGrid']): Vec2[] {
  const cx = Math.max(0, Math.floor(g.countX));
  const cy = Math.max(0, Math.floor(g.countY));
  const keep = (i: number, j: number): boolean => {
    if (g.selection === 'all') return true;
    const edgeX = i === 0 || i === cx - 1;
    const edgeY = j === 0 || j === cy - 1;
    return g.selection === 'corners' ? edgeX && edgeY : edgeX || edgeY;
  };
  const out: Vec2[] = [];
  let rows = 0;
  for (let j = 0; j < cy; j++) {
    const row: Vec2[] = [];
    for (let i = 0; i < cx; i++) if (keep(i, j)) row.push({ x: g.x0 + i * g.pitchX, y: g.y0 + j * g.pitchY });
    if (!row.length) continue;
    if (rows++ % 2 === 1) row.reverse();
    out.push(...row);
  }
  return out;
}

/** Ordered chain from the start node, with structural errors. */
function walk(graph: TemplateGraph, errors: Issue[]): GraphNode[] {
  const starts = graph.nodes.filter((n) => n.type === 'start');
  if (starts.length === 0) {
    errors.push({ message: 'Aucun bloc Départ.' });
    return [];
  }
  if (starts.length > 1) {
    for (const s of starts.slice(1)) errors.push({ nodeId: s.id, message: 'Un seul bloc Départ est autorisé.' });
    return [];
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const out = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    out.set(e.source, [...(out.get(e.source) ?? []), e.target]);
  }
  let ok = true;
  for (const [src, targets] of out) {
    if (targets.length > 1) {
      errors.push({ nodeId: src, message: 'Un bloc ne peut avoir qu’une seule sortie.' });
      ok = false;
    }
  }
  const seq: GraphNode[] = [];
  const seen = new Set<string>();
  let cur: GraphNode | undefined = starts[0];
  while (cur) {
    if (seen.has(cur.id)) {
      errors.push({ nodeId: cur.id, message: 'Boucle détectée dans la chaîne.' });
      return ok ? seq : [];
    }
    seen.add(cur.id);
    seq.push(cur);
    const next: string | undefined = out.get(cur.id)?.[0];
    cur = next === undefined ? undefined : byId.get(next);
  }
  return ok ? seq : [];
}

export function compile(graph: TemplateGraph, settings: MachineSettings, opts: CompileOptions = {}): CompileResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const scope: Record<string, number> = Object.assign(Object.create(null), paramValues(opts.params ?? [], opts.values), builtinScope(settings));
  const resolved = new Map<Id, ResolvedNode>();
  for (const n of graph.nodes) {
    const r = resolveNode(n, scope, errors);
    if (r) resolved.set(n.id, r);
  }
  const resolveErrors = errors.length > 0;
  const walked = walk(graph, errors);
  const reached = new Set(walked.map((n) => n.id));
  if (walked.length) {
    for (const n of graph.nodes) if (!reached.has(n.id)) warnings.push({ nodeId: n.id, message: 'Bloc non relié au Départ : ignoré.' });
  }
  const seq = resolveErrors ? [] : walked.map((n) => resolved.get(n.id)!);
  const start = seq[0];
  if (!start || start.type !== 'start') return { gcode: '', sequence: [], lineNodes: [], moves: [], holes: [], nodePoints: {}, errors, warnings };

  const safeZ = Number.isFinite(start.data.safeZ) && start.data.safeZ > 0 ? start.data.safeZ : settings.safeZ;
  if (!(start.data.safeZ > 0)) warnings.push({ nodeId: start.id, message: `Z de sécurité invalide : ${f(safeZ)} mm utilisé.` });

  const lines: string[] = [];
  const moves: Move[] = [];
  const holes: Vec2[] = [];
  const holeKeys = new Set<string>();
  const pos = { x: 0, y: 0, z: safeZ };
  const lineNodes: (Id | undefined)[] = [];
  const nodePoints: Record<Id, Vec2[]> = {};
  let cur: Id | undefined;
  const emit = (...l: string[]): void => {
    for (const s of l)
      if (s) {
        lines.push(s);
        lineNodes.push(cur);
      }
  };
  const go = (kind: Move['kind'], to: Partial<typeof pos>, line: string): void => {
    const next = { ...pos, ...to };
    if (next.x !== pos.x || next.y !== pos.y || next.z !== pos.z) moves.push({ kind, nodeId: cur, from: { ...pos }, to: { ...next } });
    Object.assign(pos, next);
    emit(line);
  };
  const rapidZ = (z: number): void => go('rapid', { z }, `G0 Z${f(z)}`);
  const feedZ = (z: number, feed: number): void => go('feed', { z }, `G1 Z${f(z)} F${f(feed)}`);
  const toSafe = (): void => {
    if (pos.z < safeZ) rapidZ(safeZ);
  };
  const rapidXY = (x: number, y: number): void => {
    toSafe();
    go('rapid', { x, y }, `G0 X${f(x)} Y${f(y)}`);
  };

  cur = start.id;
  emit(gcodeComment(start.data.comment), 'G21', 'G90', 'G17', 'G94', 'G54');
  rapidZ(safeZ);

  let active: Vec2[] | null = null;
  let spindleOn = false;
  for (const node of seq.slice(1)) {
    cur = node.id;
    switch (node.type) {
      case 'start':
        break;
      case 'holeGrid':
        active = holeGridPoints(node.data);
        nodePoints[node.id] = active;
        break;
      case 'points':
        active = node.data.points.map((p) => ({ x: p.x, y: p.y }));
        nodePoints[node.id] = active;
        break;
      case 'spindle':
        spindleOn = node.data.on;
        emit(node.data.on ? `M3 S${f(node.data.rpm)}` : 'M5');
        if (node.data.on && node.data.spinUp > 0) emit(`G4 P${f(node.data.spinUp)}`);
        break;
      case 'pause':
        toSafe();
        // GRBL M0 leaves the spindle running; stop it for tool changes.
        spindleOn = false;
        emit('M5', gcodeMessage(node.data.message), 'M0');
        break;
      case 'move': {
        const { x, y, z } = node.data;
        if (x !== null || y !== null) {
          toSafe();
          const words = [x !== null ? `X${f(x)}` : '', y !== null ? `Y${f(y)}` : ''].filter(Boolean).join(' ');
          go('rapid', { x: x ?? pos.x, y: y ?? pos.y }, `G0 ${words}`);
        }
        if (z !== null) rapidZ(z);
        break;
      }
      case 'gridOrigin': {
        const { holeX, holeY, fixture } = node.data;
        const fx = fixture === 0 ? undefined : settings.fixtures.find((x) => x.number === fixture);
        if (fixture !== 0 && !fx) {
          errors.push({ nodeId: node.id, message: `Équerre n°${fixture} introuvable (Réglages → équerres).` });
          break;
        }
        if (gridHomeMissing(settings)) {
          errors.push({ nodeId: node.id, message: 'Home machine inconnu : connectez la machine une fois pour le lire.' });
          break;
        }
        toSafe();
        const origin = workOriginFromGrid(settings, { i: holeX, j: holeY, fixtureId: fx?.id ?? null });
        emit(gcodeComment(`Origine trou ${holeX}·${holeY}${fx ? ` + ${fx.name}` : ''}`), ...setWorkOriginXYCommands(origin));
        // New work frame: the previous XY is meaningless, so no preview move.
        emit('G0 X0 Y0');
        pos.x = 0;
        pos.y = 0;
        break;
      }
      case 'probeZ': {
        const p = settings.probe;
        const cmds = probeZCommands(p);
        const top = p.plateThickness + p.retract;
        // Never probe with the spindle turning; each M0 waits for the resume key.
        spindleOn = false;
        emit('M5', gcodeMessage(PROBE_PLACE_MESSAGE), 'M0');
        moves.push({ kind: 'feed', nodeId: cur, from: { ...pos }, to: { ...pos, z: p.plateThickness } });
        moves.push({ kind: 'rapid', nodeId: cur, from: { ...pos, z: p.plateThickness }, to: { ...pos, z: top } });
        pos.z = top;
        emit(...cmds, gcodeMessage(PROBE_REMOVE_MESSAGE), 'M0');
        break;
      }
      case 'homeMachine':
        spindleOn = false;
        emit('M5', ...homeCommands());
        // Machine now at home: work position unknown here, so no preview move.
        pos.z = safeZ;
        break;
      case 'fixture': {
        const { fixture, useZero } = node.data;
        if (fixture === 0) {
          emit(gcodeComment('Origine XY ici'), 'G10 L20 P1 X0 Y0');
          pos.x = 0;
          pos.y = 0;
          break;
        }
        const fx = settings.fixtures.find((x) => x.number === fixture);
        if (!fx) {
          errors.push({ nodeId: node.id, message: `Équerre n°${fixture} introuvable (Réglages → équerres).` });
          break;
        }
        if (useZero && !fx.zero) warnings.push({ nodeId: node.id, message: `${fx.name} n’a pas de 0 propre : origine sur son coin de référence.` });
        const z = useZero && fx.zero ? fx.zero : { x: 0, y: 0 };
        emit(gcodeComment(`Origine ${fx.name}${useZero && fx.zero ? ' 0 propre' : ''}`));
        rapidXY(fx.dx + z.x, fx.dy + z.y);
        emit('G10 L20 P1 X0 Y0');
        pos.x = 0;
        pos.y = 0;
        break;
      }
      case 'ncFile': {
        const name = node.data.file;
        const inc = name ? opts.files?.[name] : undefined;
        if (!name) errors.push({ nodeId: node.id, message: 'Aucun fichier choisi.' });
        else if (!inc) errors.push({ nodeId: node.id, message: `Fichier « ${name} » introuvable sur cet appareil (Fichiers .nc).` });
        else if (inc.lines.length === 0) errors.push({ nodeId: node.id, message: `Fichier « ${name} » sans G-code.` });
        if (!inc || inc.lines.length === 0) break;
        if (inc.dangers > 0) warnings.push({ nodeId: node.id, message: `« ${name} » : ${inc.dangers} alerte(s) à vérifier dans Fichiers .nc.` });
        toSafe();
        emit(gcodeComment(`Fichier ${name}`), ...inc.lines);
        // The file may leave any modal state and height: back to the program's own, spindle off.
        spindleOn = false;
        emit('M5', 'G21', 'G90', 'G17', 'G94', 'G54', `G0 Z${f(safeZ)}`);
        pos.z = safeZ;
        break;
      }
      case 'drill': {
        const d = node.data;
        let bad = false;
        if (!active || active.length === 0) {
          errors.push({ nodeId: node.id, message: 'Aucun point actif avant ce perçage.' });
          bad = true;
        }
        if (!(d.depth > 0)) {
          errors.push({ nodeId: node.id, message: 'La profondeur doit être > 0.' });
          bad = true;
        }
        if (!(d.feed > 0)) {
          errors.push({ nodeId: node.id, message: 'L’avance doit être > 0.' });
          bad = true;
        }
        if (bad || !active) break;
        if (!spindleOn) warnings.push({ nodeId: node.id, message: 'Broche non démarrée avant ce perçage.' });
        if (d.retract > safeZ) warnings.push({ nodeId: node.id, message: 'Dégagement au-dessus du Z de sécurité.' });
        emit(gcodeComment(d.label));
        nodePoints[node.id] = active;
        for (const p of active) {
          rapidXY(p.x, p.y);
          rapidZ(d.retract);
          if (d.peck > 0 && d.peck < d.depth) {
            let reached = 0;
            for (let k = 1; reached < d.depth - 1e-9; k++) {
              const next = Math.min(d.depth, k * d.peck);
              if (reached > 0) {
                rapidZ(d.retract);
                rapidZ(Math.min(d.retract, -reached + 0.5));
              }
              feedZ(-next, d.feed);
              reached = next;
            }
          } else {
            feedZ(-d.depth, d.feed);
          }
          if (d.dwell > 0) emit(`G4 P${f(d.dwell)}`);
          rapidZ(d.retract);
          const key = `${f(p.x)},${f(p.y)}`;
          if (!holeKeys.has(key)) {
            holeKeys.add(key);
            holes.push({ x: p.x, y: p.y });
          }
        }
        if (pos.z !== safeZ) rapidZ(safeZ);
        break;
      }
    }
  }

  cur = undefined;
  rapidZ(safeZ);
  emit('M5', 'M30');
  const ok = errors.length === 0;
  return { gcode: ok ? lines.join('\n') + '\n' : '', sequence: ok ? seq.map((n) => n.id) : [], lineNodes: ok ? lineNodes : [], moves, holes, nodePoints, errors, warnings };
}

/** The .nc files of a compiled program, in streamed line numbers (comments are not streamed); undefined when it runs none. */
export function programSections(r: CompileResult, graph: TemplateGraph): JobSection[] | undefined {
  const files = new Map(graph.nodes.flatMap((n) => (n.type === 'ncFile' ? [[n.id, n.data.file] as const] : [])));
  if (!r.gcode || files.size === 0) return undefined;
  const out: JobSection[] = [];
  let line = 0;
  let open: { id: Id; section: JobSection } | undefined;
  r.gcode.replace(/\n$/, '').split('\n').forEach((text, k) => {
    if (cleanGcodeLine(text) === null) return;
    const id = r.lineNodes[k];
    const name = id === undefined ? undefined : files.get(id);
    if (name !== undefined && id !== undefined) {
      if (open?.id !== id) out.push((open = { id, section: { name, start: line, count: 0 } }).section);
      open.section.count++;
    } else open = undefined;
    line++;
  });
  return out.length ? out : undefined;
}

/** Index of the file a program has reached at streamed line `line`: the last one started, the first before any. */
export function sectionAt(sections: JobSection[], line: number): number {
  let at = 0;
  sections.forEach((s, k) => {
    if (line >= s.start) at = k;
  });
  return at;
}

/** One block of a step-by-step run; `nodeId` null = program end. */
export interface Step {
  nodeId: Id | null;
  /** Lines of this block only; empty when it moves nothing (points, grid). */
  lines: string[];
}

/** Splits a compiled program into one step per block, plus the footer. */
export function compileSteps(r: CompileResult): Step[] {
  if (r.errors.length || !r.gcode) return [];
  const all = r.gcode.replace(/\n$/, '').split('\n');
  const steps: Step[] = r.sequence.map((nodeId) => ({ nodeId, lines: all.filter((_, k) => r.lineNodes[k] === nodeId) }));
  const footer = all.filter((_, k) => r.lineNodes[k] === undefined);
  if (footer.length) steps.push({ nodeId: null, lines: footer });
  return steps;
}

/** G-code of one step; the trailing G4 P0 is acked only once motion is over, so "job done" = step done. */
export function stepGcode(step: Step): string {
  return step.lines.length ? [...step.lines, 'G4 P0'].join('\n') + '\n' : '';
}

import type { Id, Vec2 } from './common';
import type { MachineOptions, MachineSettings, Prefs } from './prefs';
import type { PointingMeta } from './pointing';

/* ---------- template graph (stored in React Flow shape) ---------- */

export type HoleSelection = 'all' | 'corners' | 'perimeter';

/** Stored numeric field: a number or a formula over template params, e.g. "x0 + dx*50". */
export type Numeric = number | string;

/** Node data with numeric fields of type N: Numeric when stored, number once resolved. */
export interface NodeDataMapOf<N> {
  /** Program header; exactly one, the chain starts here. */
  start: { safeZ: N; comment: string };
  /** Sets the active points: countX × countY holes from (x0, y0) in work coords. */
  holeGrid: { x0: N; y0: N; countX: N; countY: N; pitchX: N; pitchY: N; selection: HoleSelection };
  /** Sets the active points from a manual list. */
  points: { points: { x: N; y: N }[] };
  /** Drills every active point. Depth is positive, below Z0. peck 0 = single plunge. */
  drill: { label: string; depth: N; feed: N; retract: N; peck: N; dwell: N };
  /** spinUp: dwell (s) after M3 so the plunge waits for speed. */
  spindle: { on: boolean; rpm: N; spinUp: N };
  /** M0 with a message (tool change, check…). */
  pause: { message: string };
  /** Pause to lay the plate (resumed from the keyboard), Z probe at the current XY (G38.2), Z0 = plate bottom, pause to remove it. */
  probeZ: Record<string, never>;
  /** Homing cycle ($H); G54 is kept. */
  homeMachine: Record<string, never>;
  /**
   * Fixture n° `fixture`: rapids to its reference corner (dx, dy from the current X0 Y0), or to its own zero when
   * `useZero`, and makes it X0 Y0. N° 0: the current position becomes X0 Y0, no move.
   */
  fixture: { fixture: N; useZero: boolean };
  /** Work-coords move at safe Z; null axis = unchanged. */
  move: { x: N | null; y: N | null; z: N | null };
  /** G54 XY = bed hole (holeX, holeY) + fixture by number (0 = none), then rapid to X0 Y0. */
  gridOrigin: { holeX: N; holeY: N; fixture: N };
  /** Runs an imported .nc file, by name (the file stays on the device). */
  ncFile: { file: string };
}
export type NodeDataMap = NodeDataMapOf<Numeric>;
export type ResolvedNodeDataMap = NodeDataMapOf<number>;
export type NodeType = keyof NodeDataMap;

/** Run-time input of a template, asked before launch (keyboard or panel). */
export interface TemplateParam {
  /** Identifier used in formulas: [a-zA-Z_][a-zA-Z0-9_]*. */
  key: string;
  label: string;
  default: number;
  min?: number;
  max?: number;
}

export type GraphNode = {
  [K in NodeType]: { id: Id; type: K; position: Vec2; data: NodeDataMap[K] };
}[NodeType];

/** Sequence edge: steps run from `start` following edges; each node has at most one outgoing edge. */
export interface GraphEdge {
  id: Id;
  source: Id;
  target: Id;
}

export interface TemplateGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Where a template was generated, when it comes from another app. */
export interface TemplateOrigin {
  app: 'prep';
  projectId: Id;
  projectName: string;
  generatedAt: number;
  /** Signature of the inputs it was built from (prep: screws). */
  sourceKey: string;
}

export interface Template {
  id: Id;
  name: string;
  description: string;
  graph: TemplateGraph;
  params: TemplateParam[];
  updatedAt: number;
  /** Absent = normal program. */
  kind?: 'pointing';
  origin?: TemplateOrigin;
  /** Set by importPointing; updatedAt beyond it means edited since import. */
  importedAt?: number;
}

export interface Project {
  id: Id;
  name: string;
  notes: string;
  templates: Template[];
  /** Overrides of the global machine options; an absent key follows the global setting. */
  options?: Partial<MachineOptions>;
  createdAt: number;
  updatedAt: number;
}

export interface CncData {
  version: 1;
  settings: MachineSettings;
  prefs: Prefs;
  /** Global templates, copied into projects. */
  library: Template[];
  projects: Project[];
  /** Pointing programs imported from Prépa CNC. */
  pointings: Template[];
  /** Meta of each pointing, by template id. */
  pointingMeta: Record<Id, PointingMeta>;
  /** .nc file names attached to each Prépa job, by pointing id (files stay on the device). */
  jobFiles: Record<Id, string[]>;
}

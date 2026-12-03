// Shared contracts: persisted data, template graph, hub protocol. Rust mirrors HubMsg/ClientMsg (desktop/shell/src-tauri/src/cnc).

export type Id = string;
export interface Vec2 {
  x: number;
  y: number;
}

/* ---------- machine settings ---------- */

export type GridReference = 'home' | 'mpos';
/** Corner of the bed where the machine homes, seen from the front (X+ right, Y+ back). */
export type HomeCorner = 'bl' | 'br' | 'tl' | 'tr';

/**
 * Holes of the bed grid. reference 'home': MPos = home + sign · (origin + (index − indexBase) · pitch).
 * reference 'mpos': MPos = origin + sign · (index − indexBase) · pitch.
 */
export interface GridSettings {
  /** 'home': origin is the distance from the homing position (machineHome), whatever G54 is; 'mpos': origin is raw MPos. */
  reference: GridReference;
  pitchX: number;
  pitchY: number;
  /** Hole (indexBase, indexBase): distance from home ('home') or MPos ('mpos'). */
  originX: number;
  originY: number;
  /** Direction holes are counted in machine space: +1 when home is on the min side (left / front). */
  signX: 1 | -1;
  signY: 1 | -1;
  /** Signs follow the homing direction read from the machine ($23) instead of the corner picked by hand. */
  cornerFromMachine: boolean;
  /** Raw MPos origin of data saved before the home reference; converted once the home is known. */
  legacyMposOrigin?: Vec2;
  indexBase: 0 | 1;
  thread: string;
}

/** `measured`: where a homing cycle ended; otherwise computed from the GRBL settings ($23, $27, $130, $131). */
export interface MachineHome extends Vec2 {
  /** Unknown until a homing cycle or `$132` is seen. */
  z?: number;
  measured: boolean;
}

/** Physical locating piece (équerre…) whose reference corner sits at hole + (dx, dy), machine axes. */
export interface Fixture {
  id: Id;
  number: number;
  name: string;
  dx: number;
  dy: number;
  /** Own work zero of a jig, from its reference corner (machine axes); none when the piece has no zero. */
  zero?: Vec2;
}

export interface ProbeSettings {
  plateThickness: number;
  maxTravel: number;
  feedFast: number;
  feedSlow: number;
  /** Lift after touch, above the plate. */
  retract: number;
}

export interface JogSettings {
  steps: number[];
  feedXY: number;
  feedZ: number;
  /** Held key / button jogs until released, instead of one step per press. */
  continuous: boolean;
}

/** Machine behaviour: set globally, overridden per project, then on the control screen. */
export interface MachineOptions {
  /** Pausing a job also stops the spindle (GRBL spindle stop override); resuming restarts it. */
  pauseSpindle: boolean;
  /** XY rapids (go to zero, go to, grid hole) keep the current Z instead of lifting to the machine top. */
  keepZ: boolean;
}

export interface MachineSettings {
  grid: GridSettings;
  /** MPos of the homing position, kept across sessions; grid 'home' reference. */
  machineHome?: MachineHome;
  fixtures: Fixture[];
  probe: ProbeSettings;
  jog: JogSettings;
  /** Default safe Z (work coords) for rapids. */
  safeZ: number;
  baud: number;
  /** Keyboard / USB keypad shortcuts. */
  keymap: KeyBinding[];
  options: MachineOptions;
}

/* ---------- keyboard shortcuts ---------- */

export type Axis = 'x' | 'y' | 'z';

export type KeyAction =
  | { kind: 'jog'; axis: Axis; dir: 1 | -1 }
  /** Next / previous jog step of settings.jog.steps. */
  | { kind: 'step'; dir: 1 | -1 }
  /** Toggles jog between step and continuous. */
  | { kind: 'jogMode' }
  | { kind: 'home' }
  | { kind: 'unlock' }
  | { kind: 'probe' }
  /** Hold when running, resume when held. */
  | { kind: 'holdResume' }
  | { kind: 'stop' }
  /** 'ask': the axes are picked from a list at each press. */
  | { kind: 'zero'; axes: Axis[] | 'ask' }
  /** Cancels the jog in progress (never a running program). */
  | { kind: 'jogCancel' }
  /** The current position takes these work coordinates (G10 L20); an absent axis is untouched. */
  | { kind: 'setWork'; values: Partial<Record<Axis, number>> }
  /** Rapid to work zero on these axes, Z lifted first when X or Y moves. */
  | { kind: 'gotoZero'; axes: Axis[] | 'ask' }
  /** Rapid to fixed work coordinates; an absent axis does not move. */
  | { kind: 'goto'; to: Partial<Record<Axis, number>> }
  /** Grid hole i·j (with a fixture or not): set the XY work origin there, rapid to it, or both. */
  | { kind: 'gridHole'; i: number; j: number; fixtureId: Id | null; mode: GridHoleMode }
  /** Wizard: hole X, hole Y, fixture, then set G54 XY there and move to it. */
  | { kind: 'gridOrigin' }
  /** List every template, pick one with the arrows, then param entry and launch. */
  | { kind: 'pickTemplate' }
  /** Imported .nc file; `name` is kept to label the key and to find the file again. */
  | { kind: 'runProgram'; fileId: Id; name: string }
  /** List every imported .nc file, pick one with the arrows and launch it. */
  | { kind: 'pickProgram' }
  /** Pick a project then a template, and run it block by block, Enter between blocks. */
  | { kind: 'stepProject' }
  /** projectId null = global library template, or the pointings when scope is 'pointings'. */
  | { kind: 'runTemplate'; projectId: Id | null; templateId: Id; scope?: 'pointings' }
  /** Prépa job (pointing id, null = picked from a list): G54 XY on its reference hole + work zero offset, then rapid to X0 Y0. */
  | { kind: 'workZero'; templateId: Id | null };
export type KeyActionKind = KeyAction['kind'];
export type GridHoleMode = 'set' | 'goto' | 'both';

export interface KeyBinding {
  id: Id;
  /** KeyboardEvent.code: physical key, independent of AZERTY/QWERTY. */
  code: string;
  /** KeyboardEvent.key at assignment time, for display. */
  label: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  action: KeyAction;
  /** Two presses needed (big overlay on the first). Never for stop/holdResume. */
  confirm: boolean;
}

/** Per-install display preferences, synced with the data. */
export interface Prefs {
  /** Selection highlight colour (preview, G-code, selected block), CSS hex. */
  highlight: string;
  /** Custom colour per physical key (KeyboardEvent.code → #rrggbb); beats any swatch. */
  keyColors: Record<string, string>;
  /** Named colour swatches; changing one recolours every key using it. */
  palette: Swatch[];
  /** Swatch explicitly chosen for a key; otherwise the action's auto swatch. */
  keySwatch: Record<string, Id>;
  /** Printed keycap sticker size, mm. */
  sticker: { w: number; h: number };
  /** Default content of a bound key (screen and sticker). */
  keyDisplay: KeyDisplay;
  /** Per physical key overrides: custom text and/or display mode. */
  keyLabels: Record<string, { text?: string; display?: KeyDisplay }>;
}

export type KeyDisplay = 'text' | 'icon' | 'both';

export interface Swatch {
  id: Id;
  name: string;
  color: string;
}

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

/** Stock and screws a pointing program was generated for, in mm from the reference hole (jig corner hole). */
export interface PointingMeta {
  refHole: { i: number; j: number };
  thickness: number;
  stock: { x: number; y: number; w: number; h: number };
  screws: Vec2[];
  pitch: number;
  /** Work X0 Y0 from the reference hole, machine axes; absent = the hole itself. */
  workZero?: Vec2;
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

/* ---------- compiler output ---------- */

export interface Move {
  kind: 'rapid' | 'feed';
  /** Block that produced it; undefined for header/footer. */
  nodeId?: Id;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
}

export interface Issue {
  nodeId?: Id;
  message: string;
}

export interface CompileResult {
  gcode: string;
  moves: Move[];
  /** Drilled points, for the preview. */
  holes: Vec2[];
  /** Blocks in execution order, from Départ (empty on error). */
  sequence: Id[];
  /** Block of each G-code line (same length as gcode lines), undefined for header/footer. */
  lineNodes: (Id | undefined)[];
  /** Points set by grid/points blocks and drilled by drill blocks. */
  nodePoints: Record<Id, Vec2[]>;
  errors: Issue[];
  warnings: Issue[];
}

/* ---------- GRBL status ---------- */

export type MachineState = 'Idle' | 'Run' | 'Hold' | 'Jog' | 'Alarm' | 'Door' | 'Check' | 'Home' | 'Sleep' | 'Unknown';
export interface Xyz {
  x: number;
  y: number;
  z: number;
}
export interface MachineStatus {
  state: MachineState;
  /** Sub-state, e.g. Hold:0. */
  sub?: number;
  mpos: Xyz;
  wpos: Xyz;
  /** Work coordinate offset (last seen; GRBL sends it every few reports). */
  wco: Xyz;
  feed: number;
  spindle: number;
  /** Pin flags, e.g. "P" probe, "XYZ" limits. */
  pins: string;
}

/* ---------- hub protocol (desktop Rust hub ↔ UI clients) ---------- */

export type Realtime = 'status' | 'hold' | 'resume' | 'reset' | 'jogCancel' | 'spindleStop';

export type ClientMsg =
  | { t: 'ports' }
  | { t: 'connect'; port: string; baud: number }
  | { t: 'disconnect' }
  /** Line(s) sent ok-acked one by one; rejected while a job runs. */
  | { t: 'send'; lines: string[] }
  | { t: 'realtime'; cmd: Realtime }
  /** `startLine`/`preamble`: a resumed program (see `resumeFrom`), echoed in `JobInfo` for progress. */
  | { t: 'job.start'; name: string; gcode: string; startLine?: number; preamble?: number }
  /** Soft reset + drop the queue. */
  | { t: 'job.stop' };

export interface PortInfo {
  name: string;
  label: string;
}

export type JobState = 'idle' | 'running' | 'paused' | 'done' | 'error' | 'stopped';

export interface JobInfo {
  state: JobState;
  name: string;
  acked: number;
  total: number;
  /** Resumed job: first original program line streamed after the preamble (`jobProgramLine`). */
  startLine?: number;
  /** Resumed job: lines of the preamble at the head of the streamed G-code. */
  preamble?: number;
  error?: string;
}

export type HubMsg =
  | { t: 'ports'; ports: PortInfo[] }
  | { t: 'conn'; connected: boolean; port?: string; error?: string }
  /** Console traffic; `status` lines (<…>) are sent as `status` instead. */
  | { t: 'line'; dir: 'rx' | 'tx'; text: string }
  | { t: 'status'; raw: string }
  | { t: 'job'; job: JobInfo }
  /** Persisted data changed (another client saved). */
  | { t: 'data'; rev: number }
  /** First message on every (re)connect. */
  | { t: 'snapshot'; snap: HubSnapshot };

/** Full state sent to a client when it (re)connects, so a phone that drops wifi resyncs. */
export interface HubSnapshot {
  connected: boolean;
  port?: string;
  lastStatus?: string;
  job: JobInfo;
  rev: number;
}

export interface Revisioned {
  rev: number;
  data: CncData | null;
}

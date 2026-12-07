// Node catalog: labels, editable fields, defaults, starter graphs.
import { newId } from './id';
import type { GraphEdge, GraphNode, NodeDataMap, NodeType, TemplateGraph, Vec2 } from './types';

export interface FieldSpec {
  key: string;
  label: string;
  kind: 'number' | 'text' | 'bool' | 'select' | 'nullableNumber' | 'points' | 'file';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}

export interface NodeSpec {
  label: string;
  description: string;
  color: string;
  fields: FieldSpec[];
}

export const NODE_SPECS: Record<NodeType, NodeSpec> = {
  start: {
    label: 'Départ',
    description: 'En-tête du programme ; la chaîne commence ici.',
    color: '#10b981',
    fields: [
      { key: 'safeZ', label: 'Z de sécurité', kind: 'number', unit: 'mm', min: 0.5, step: 0.5 },
      { key: 'comment', label: 'Commentaire', kind: 'text' },
    ],
  },
  holeGrid: {
    label: 'Grille de trous',
    description: 'Points actifs : grille de trous en coordonnées pièce.',
    color: '#3b82f6',
    fields: [
      { key: 'x0', label: 'X départ', kind: 'number', unit: 'mm', step: 0.1 },
      { key: 'y0', label: 'Y départ', kind: 'number', unit: 'mm', step: 0.1 },
      { key: 'countX', label: 'Nombre en X', kind: 'number', min: 1, step: 1 },
      { key: 'countY', label: 'Nombre en Y', kind: 'number', min: 1, step: 1 },
      { key: 'pitchX', label: 'Pas X', kind: 'number', unit: 'mm', step: 0.1 },
      { key: 'pitchY', label: 'Pas Y', kind: 'number', unit: 'mm', step: 0.1 },
      {
        key: 'selection',
        label: 'Sélection',
        kind: 'select',
        options: [
          { value: 'all', label: 'Tous' },
          { value: 'corners', label: 'Coins' },
          { value: 'perimeter', label: 'Périmètre' },
        ],
      },
    ],
  },
  points: {
    label: 'Points',
    description: 'Points actifs : liste manuelle en coordonnées pièce.',
    color: '#6366f1',
    fields: [{ key: 'points', label: 'Points', kind: 'points', unit: 'mm' }],
  },
  drill: {
    label: 'Perçage/Pointage',
    description: 'Perce chaque point actif (débourrage si pas > 0).',
    color: '#ef4444',
    fields: [
      { key: 'label', label: 'Nom', kind: 'text' },
      { key: 'depth', label: 'Profondeur', kind: 'number', unit: 'mm', min: 0.01, step: 0.1 },
      { key: 'feed', label: 'Avance', kind: 'number', unit: 'mm/min', min: 1, step: 10 },
      { key: 'retract', label: 'Dégagement', kind: 'number', unit: 'mm', min: 0, step: 0.5 },
      { key: 'peck', label: 'Pas de débourrage', kind: 'number', unit: 'mm', min: 0, step: 0.1 },
      { key: 'dwell', label: 'Temporisation', kind: 'number', unit: 's', min: 0, step: 0.1 },
    ],
  },
  spindle: {
    label: 'Broche',
    description: 'Démarre (M3) ou arrête (M5) la broche.',
    color: '#f59e0b',
    fields: [
      { key: 'on', label: 'En marche', kind: 'bool' },
      { key: 'rpm', label: 'Vitesse', kind: 'number', unit: 'tr/min', min: 0, step: 100 },
      { key: 'spinUp', label: 'Montée en vitesse', kind: 'number', unit: 's', min: 0, step: 0.5 },
    ],
  },
  pause: {
    label: 'Pause',
    description: 'Arrête la broche (M5) puis le programme (M0) avec un message.',
    color: '#a855f7',
    fields: [{ key: 'message', label: 'Message', kind: 'text' }],
  },
  probeZ: {
    label: 'Palpage Z',
    description: 'Pause pour poser la plaque (validation au clavier), palpe Z à la position XY courante, Z0 = dessous de la plaque, puis pause pour la retirer.',
    color: '#14b8a6',
    fields: [],
  },
  homeMachine: {
    label: 'Home machine',
    description: 'Prise d’origine machine ($H) ; l’origine pièce G54 est conservée.',
    color: '#78716c',
    fields: [],
  },
  fixture: {
    label: 'Équerre / gabarit',
    description: 'Va au coin de référence de l’équerre ou du gabarit (son décalage depuis le X0 Y0 courant), ou à son propre 0, et en fait le X0 Y0. N° 0 : la position actuelle devient X0 Y0.',
    color: '#0891b2',
    fields: [
      { key: 'fixture', label: 'N° d’équerre / gabarit (0 = ici)', kind: 'number', min: 0, step: 1 },
      { key: 'useZero', label: 'Utiliser le 0 du gabarit', kind: 'bool' },
    ],
  },
  move: {
    label: 'Déplacement',
    description: 'Déplacement rapide en coordonnées pièce, via le Z de sécurité.',
    color: '#64748b',
    fields: [
      { key: 'x', label: 'X', kind: 'nullableNumber', unit: 'mm', step: 0.1 },
      { key: 'y', label: 'Y', kind: 'nullableNumber', unit: 'mm', step: 0.1 },
      { key: 'z', label: 'Z', kind: 'nullableNumber', unit: 'mm', step: 0.1 },
    ],
  },
  gridOrigin: {
    label: 'Origine grille',
    description: 'Origine pièce XY (G54) sur un trou de la grille, décalée de l’équerre, puis va à X0 Y0.',
    color: '#0ea5e9',
    fields: [
      { key: 'holeX', label: 'Trou X', kind: 'number', step: 1 },
      { key: 'holeY', label: 'Trou Y', kind: 'number', step: 1 },
      { key: 'fixture', label: 'N° d’équerre (0 = aucune)', kind: 'number', min: 0, step: 1 },
    ],
  },
  ncFile: {
    label: 'Fichier .nc',
    description: 'Exécute un fichier G-code importé (Fichiers .nc), depuis l’origine pièce courante. Ajouter une Pause avant pour changer d’outil.',
    color: '#84cc16',
    fields: [{ key: 'file', label: 'Fichier', kind: 'file' }],
  },
};

const DEFAULTS: { [K in NodeType]: () => NodeDataMap[K] } = {
  start: () => ({ safeZ: 5, comment: '' }),
  holeGrid: () => ({ x0: 0, y0: 0, countX: 5, countY: 3, pitchX: 50, pitchY: 50, selection: 'corners' }),
  points: () => ({ points: [] }),
  drill: () => ({ label: 'Pointage', depth: 1, feed: 100, retract: 2, peck: 0, dwell: 0 }),
  spindle: () => ({ on: true, rpm: 10000, spinUp: 2 }),
  pause: () => ({ message: '' }),
  probeZ: () => ({}),
  homeMachine: () => ({}),
  fixture: () => ({ fixture: 1, useZero: false }),
  move: () => ({ x: null, y: null, z: null }),
  gridOrigin: () => ({ holeX: 1, holeY: 1, fixture: 0 }),
  ncFile: () => ({ file: '' }),
};

export function defaultNodeData<K extends NodeType>(type: K): NodeDataMap[K] {
  return DEFAULTS[type]();
}

export function isNodeType(v: unknown): v is NodeType {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(NODE_SPECS, v);
}

export function createNode<K extends NodeType>(type: K, position: Vec2, data?: Partial<NodeDataMap[K]>): GraphNode {
  return { id: newId(), type, position: { ...position }, data: { ...defaultNodeData(type), ...data } } as GraphNode;
}

/** Short key params shown on a block. */
export function summarize(n: Pick<GraphNode, 'type' | 'data'>): string {
  const d = n.data as Record<string, any>;
  switch (n.type) {
    case 'start':
      return `Z sécurité ${d.safeZ} mm${d.comment ? ` · ${d.comment}` : ''}`;
    case 'holeGrid':
      return `${d.countX}×${d.countY} · pas ${d.pitchX}×${d.pitchY} · ${d.selection}`;
    case 'points':
      return `${d.points.length} point${d.points.length > 1 ? 's' : ''}`;
    case 'drill':
      return `${d.label || 'Perçage'} · prof. ${d.depth} mm · F${d.feed}${typeof d.peck === 'string' || d.peck > 0 ? ` · débourrage ${d.peck}` : ''}`;
    case 'spindle':
      return d.on ? `M3 · ${d.rpm} tr/min` : 'M5 · arrêt';
    case 'pause':
      return d.message || 'M0';
    case 'probeZ':
      return 'G38.2 · Z0 · confirmation';
    case 'homeMachine':
      return '$H';
    case 'fixture':
      return d.fixture === 0 ? 'X0 Y0 ici' : `équerre n°${d.fixture}${d.useZero ? ' · son 0' : ''}`;
    case 'gridOrigin':
      return `trou ${d.holeX}·${d.holeY}${d.fixture && d.fixture !== 0 ? ` · équerre n°${d.fixture}` : ''}`;
    case 'ncFile':
      return d.file || 'aucun fichier';
    case 'move':
      return (['x', 'y', 'z'] as const).map((a) => `${a.toUpperCase()}${d[a] ?? '·'}`).join(' ');
  }
}

export function starterGraph(): TemplateGraph {
  return { nodes: [createNode('start', { x: 0, y: 0 })], edges: [] };
}

/** Chains nodes left to right with sequence edges. */
function chain(nodes: GraphNode[]): TemplateGraph {
  const edges: GraphEdge[] = [];
  for (let k = 1; k < nodes.length; k++) {
    edges.push({ id: newId(), source: nodes[k - 1]!.id, target: nodes[k]!.id });
  }
  return { nodes, edges };
}

/** A .nc file as a grouped program reads it. */
export interface GroupFile {
  name: string;
  /** Tools in the order the file uses them. */
  tools: { number: number; diameter?: number }[];
}

/** Graph running the files in order, with a pause wherever the tool changes from one file to the next. */
export function groupGraph(files: GroupFile[]): TemplateGraph {
  const nodes: GraphNode[] = [createNode('start', { x: 0, y: 0 })];
  const at = (): Vec2 => ({ x: nodes.length * 260, y: 0 });
  let tool: number | undefined;
  for (const f of files) {
    const first = f.tools[0];
    if (first && tool !== undefined && first.number !== tool) {
      nodes.push(createNode('pause', at(), { message: `Changer d’outil : T${first.number}${first.diameter ? ` Ø${first.diameter}` : ''}` }));
    }
    nodes.push(createNode('ncFile', at(), { file: f.name }));
    tool = f.tools.at(-1)?.number ?? tool;
  }
  return chain(nodes);
}

export function exampleCornerSpotGraph(): TemplateGraph {
  const at = (k: number): Vec2 => ({ x: k * 260, y: 0 });
  return chain([
    createNode('start', at(0), { comment: 'Pointage coins 5x3' }),
    createNode('spindle', at(1), { on: true, rpm: 10000 }),
    createNode('holeGrid', at(2), { countX: 5, countY: 3, pitchX: 50, pitchY: 50, selection: 'corners' }),
    createNode('drill', at(3), { label: 'Pointage', depth: 1 }),
    createNode('spindle', at(4), { on: false }),
  ]);
}

import { newId } from '../id';
import { exampleCornerSpotGraph, groupGraph, starterGraph, type GroupFile } from '../nodes';
import { defaultKeymap } from '../keys';
import { defaultOptions } from '../options';
import type { CncData, GraphEdge, GraphNode, MachineSettings, Prefs, Project, Swatch, Template } from '../types';

export { newId };

export function defaultSettings(): MachineSettings {
  return {
    grid: {
      reference: 'home',
      pitchX: 50,
      pitchY: 50,
      originX: 0,
      originY: 0,
      signX: 1,
      signY: 1,
      cornerFromMachine: true,
      indexBase: 1,
      thread: 'M6',
    },
    fixtures: [{ id: newId(), number: 6, name: 'Équerre n°6', dx: 12.5, dy: 12.5 }],
    probe: { plateThickness: 20, maxTravel: 30, feedFast: 100, feedSlow: 25, retract: 5 },
    jog: { steps: [0.1, 1, 10, 50], feedXY: 2000, feedZ: 500, continuous: false },
    safeZ: 5,
    baud: 115200,
    machineCoords: 'grbl',
    keymap: defaultKeymap(),
    options: defaultOptions(),
  };
}

export const DEFAULT_HIGHLIGHT = '#e8890c';

/** Built-in swatches; their ids are the auto swatches of actions (see autoSwatchId). */
export function defaultPalette(): Swatch[] {
  return [
    { id: 'xy', name: 'Jog XY', color: '#7fb2f0' },
    { id: 'z', name: 'Jog Z', color: '#b49cf0' },
    { id: 'step', name: 'Pas', color: '#c4ccd4' },
    { id: 'machine', name: 'Machine', color: '#7fd1a8' },
    { id: 'safety', name: 'Sécurité', color: '#f08a8d' },
    { id: 'templates', name: 'Modèles', color: '#f2c46b' },
  ];
}

export function defaultPrefs(): Prefs {
  return {
    highlight: DEFAULT_HIGHLIGHT,
    keyColors: {},
    palette: defaultPalette(),
    keySwatch: {},
    sticker: { w: 10, h: 10 },
    keyDisplay: 'both',
    keyLabels: {},
  };
}

export function newTemplate(name: string): Template {
  return { id: newId(), name, description: '', graph: starterGraph(), params: [], updatedAt: Date.now() };
}

/** Program running several .nc files one after the other. */
export function groupTemplate(name: string, files: GroupFile[]): Template {
  return { ...newTemplate(name), description: files.map((f) => f.name).join(' + '), graph: groupGraph(files) };
}

export function newProject(name: string): Project {
  const now = Date.now();
  return { id: newId(), name, notes: '', templates: [], createdAt: now, updatedAt: now };
}

export function defaultData(): CncData {
  const example: Template = {
    ...newTemplate('Pointage coins 5×3'),
    description: 'Pointe les 4 coins d’une grille 5×3 au pas de 50 mm.',
    graph: exampleCornerSpotGraph(),
    params: [
      { key: 'dx', label: 'Décalage X (trous)', default: 0 },
      { key: 'dy', label: 'Décalage Y (trous)', default: 0 },
    ],
  };
  for (const n of example.graph.nodes) if (n.type === 'holeGrid') Object.assign(n.data, { x0: 'dx*pitchX', y0: 'dy*pitchY' });
  return {
    version: 1,
    settings: defaultSettings(),
    prefs: defaultPrefs(),
    library: [example],
    projects: [],
    pointings: [],
    pointingMeta: {},
    jobFiles: {},
  };
}

/** Deep copy with fresh template, node and edge ids. */
export function cloneTemplate(t: Template, name?: string): Template {
  const ids = new Map<string, string>();
  const nodes = t.graph.nodes.map((n) => {
    const id = newId();
    ids.set(n.id, id);
    return { ...structuredClone(n), id } as GraphNode;
  });
  const edges = t.graph.edges.flatMap((e): GraphEdge[] => {
    const source = ids.get(e.source);
    const target = ids.get(e.target);
    return source && target ? [{ id: newId(), source, target }] : [];
  });
  const extra = { ...(t.kind ? { kind: t.kind } : {}), ...(t.origin ? { origin: { ...t.origin } } : {}) };
  return {
    id: newId(),
    name: name ?? t.name,
    description: t.description,
    graph: { nodes, edges },
    params: structuredClone(t.params),
    updatedAt: Date.now(),
    ...extra,
  };
}

import { newId } from '@toolbox/cnc-core';
import { rectanglePart } from '@toolbox/cnc-stock';
import { type KeyValue, PREP_KEY, createPrepStore, newPrepProject, type PrepData, type PrepProject } from '../src/shared/data';

export function memoryKv(initial?: unknown): KeyValue & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>(initial === undefined ? [] : [[PREP_KEY, initial]]);
  return { map, get: async (k) => map.get(k), set: async (k, v) => void map.set(k, v) };
}

/** 100 x 50 part placed at the origin with a forced stock around it. */
export function seededProject(): PrepProject {
  const sp = rectanglePart(100, 50, 'Plaque', 'part1');
  return {
    ...newPrepProject('Test prépa'),
    id: 'proj1',
    parts: [{ id: 'part1', name: 'Plaque', kind: 'rect', contours: sp.contours, quantity: 1 }],
    instances: [{ id: newId(), partId: 'part1', x: 0, y: 0, rotation: 0 }],
    stockRect: { x: -60, y: -60, w: 220, h: 170 },
  };
}

export const seededStore = (p: PrepProject = seededProject()) => {
  const data: PrepData = { version: 1, projects: [p] };
  const kv = memoryKv(data);
  return { kv, store: createPrepStore(kv) };
};

export const DXF = [
  '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
  '0', 'SECTION', '2', 'ENTITIES',
  ...[[0, 0, 80, 0], [80, 0, 80, 40], [80, 40, 0, 40], [0, 40, 0, 0]].flatMap(([a, b, c, d]) => ['0', 'LINE', '8', '0', '10', String(a), '20', String(b), '11', String(c), '21', String(d)]),
  '0', 'HATCH', '8', '0',
  '0', 'ENDSEC', '0', 'EOF',
].join('\n');

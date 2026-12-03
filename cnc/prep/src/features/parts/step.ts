import type { Occt } from 'occt-import-js';
import { type Plate, plateFromMesh } from '@toolbox/cnc-stock';

let occt: Promise<Occt> | null = null;

/** WASM (7 MB) fetched on the first STEP only. */
function loadOcct(): Promise<Occt> {
  occt ??= Promise.all([import('occt-import-js'), import('occt-import-js/dist/occt-import-js.wasm?url')]).then(([m, w]) => m.default({ locateFile: () => w.default }));
  occt.catch(() => (occt = null));
  return occt;
}

/** STEP bytes → flat plate (outline + through holes), mm; null when nothing usable. */
export async function readStepPlate(bytes: Uint8Array): Promise<Plate | null> {
  const r = (await loadOcct()).ReadStepFile(bytes, { linearUnit: 'millimeter', linearDeflectionType: 'absolute_value', linearDeflection: 0.02, angularDeflection: 0.1 });
  if (!r.success || !r.meshes.length) return null;
  return plateFromMesh(r.meshes.map((m) => ({ positions: m.attributes.position.array, indices: m.index.array })));
}

// Arranger registry; 'auto' runs every registered arranger.
import { type ArrangeConstraints, type ArrangeItem, type Arrangement, type Arranger, bboxArea } from './arranger';
import { blocksArranger } from './blocks';
import { contourArranger } from './contour';
import { shelfArranger } from './shelf';

export * from './arranger';
export { blockPacking, blocksArrange, lanePackings, packingArrangement, type BlockPacking } from './blocks';

const REGISTRY = new Map<string, Arranger>();

export function registerArranger(a: Arranger): void {
  REGISTRY.set(a.id, a);
}

export const arrangerIds = (): string[] => [...REGISTRY.keys()];

/** Every registered arranger combined. */
export const AUTO_ARRANGER = 'auto';
export const DEFAULT_ARRANGER = AUTO_ARRANGER;

registerArranger(shelfArranger);
registerArranger(contourArranger);
registerArranger(blocksArranger);

/** Candidates of one arranger (or all with 'auto'), smallest bbox first, duplicates removed. */
export function arrange(items: ArrangeItem[], c: ArrangeConstraints = {}, arranger: string = DEFAULT_ARRANGER): Arrangement[] {
  const list = arranger === AUTO_ARRANGER ? [...REGISTRY.values()] : [REGISTRY.get(arranger)].filter((a): a is Arranger => !!a);
  if (!list.length) throw new Error(`Unknown arranger: ${arranger}`);
  const seen = new Set<string>();
  const out: Arrangement[] = [];
  for (const a of list)
    for (const r of a.arrange(items, c)) {
      const key = r.instances.map((i) => `${i.part.id}:${i.x.toFixed(3)},${i.y.toFixed(3)},${i.rotation}`).sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(r);
    }
  return out.sort((a, b) => bboxArea(a.bbox) - bboxArea(b.bbox));
}


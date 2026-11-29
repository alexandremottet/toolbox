// Bbox shelf packing: rows of part bboxes, one candidate per first-row width and orientation strategy.
import { type Arranger, effectiveGap, expandItems, normalized } from './arranger';
import { type Instance, type Part, instanceBBox } from './part';

interface Oriented {
  part: Part;
  rotation: number;
  w: number;
  h: number;
  minX: number;
  minY: number;
}

function orient(part: Part, rotation: number): Oriented {
  const b = instanceBBox({ part, x: 0, y: 0, rotation });
  return { part, rotation, w: b.maxX - b.minX, h: b.maxY - b.minY, minX: b.minX, minY: b.minY };
}

export const shelfArranger: Arranger = {
  id: 'shelf',
  arrange(items, c) {
    const gap = effectiveGap(c);
    const rotations = c.rotations?.length ? c.rotations : [0, 90];
    const copies = expandItems(items);
    if (!copies.length) return [];
    const cache = new Map<string, Oriented[]>();
    const options = (p: Part): Oriented[] => {
      let o = cache.get(p.id);
      if (!o) cache.set(p.id, (o = rotations.map((r) => orient(p, r))));
      return o;
    };
    // Strategies: one fixed rotation for all, or per part the flattest / the narrowest.
    const strategies: ((p: Part) => Oriented)[] = [
      ...rotations.map((_, k) => (p: Part) => options(p)[k]!),
      (p: Part) => options(p).reduce((a, b) => (b.h < a.h - 1e-9 ? b : a)),
      (p: Part) => options(p).reduce((a, b) => (b.w < a.w - 1e-9 ? b : a)),
    ];
    const out = [];
    for (const pick of strategies) {
      const list = copies.map(pick).sort((a, b) => b.h - a.h);
      const widths = new Set<number>();
      let acc = -gap;
      for (const o of list) widths.add(+(acc += o.w + gap).toFixed(6));
      for (const W of widths) {
        const inst: Instance[] = [];
        let x = 0;
        let y = 0;
        let shelfH = 0;
        for (const o of list) {
          if (x > 0 && x + o.w > W + 1e-6) {
            y += shelfH + gap;
            x = 0;
            shelfH = 0;
          }
          inst.push({ part: o.part, rotation: o.rotation, x: x - o.minX, y: y - o.minY });
          x += o.w + gap;
          shelfH = Math.max(shelfH, o.h);
        }
        out.push(normalized('shelf', inst));
      }
    }
    return out;
  },
};

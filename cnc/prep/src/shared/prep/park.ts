import { instanceBBox, type Rect } from '@toolbox/cnc-stock';
import type { PrepPart } from '../data';
import { toStockPart } from './derive';

export interface ParkItem {
  part: PrepPart;
  count: number;
}

export interface ParkSpot {
  partId: string;
  x: number;
  y: number;
  rotation: number;
}

/** Copies lined up in columns to the right of the stock, `gap` apart (and from the stock), never overlapping. */
export function parkSpots(items: ParkItem[], stock: Rect, gap: number): ParkSpot[] {
  const out: ParkSpot[] = [];
  let colX = stock.x + stock.w + gap;
  let y = stock.y;
  let colW = 0;
  for (const { part, count } of items) {
    const b = instanceBBox({ part: toStockPart(part), x: 0, y: 0, rotation: 0 });
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    for (let n = 0; n < count; n++) {
      if (y > stock.y && y + h > stock.y + stock.h) {
        colX += colW + gap;
        y = stock.y;
        colW = 0;
      }
      out.push({ partId: part.id, x: colX - b.minX, y: y - b.minY, rotation: 0 });
      y += h + gap;
      colW = Math.max(colW, w);
    }
  }
  return out;
}

import { describe, expect, it } from 'vitest';
import { type BBox, boxesClash, freeSpot, moveBox, slideMove } from '../src';

const box = (x: number, y: number, w: number, h: number): BBox => ({ minX: x, minY: y, maxX: x + w, maxY: y + h });

describe('box collisions', () => {
  it('clash with a gap: touching at the gap is fine, closer is not', () => {
    const a = box(0, 0, 10, 10);
    expect(boxesClash(a, box(15, 0, 10, 10), 5)).toBe(false);
    expect(boxesClash(a, box(14.9, 0, 10, 10), 5)).toBe(true);
    expect(boxesClash(a, box(12, 20, 10, 10), 5)).toBe(false);
    expect(boxesClash(a, box(12, 12, 10, 10), 5)).toBe(true);
    expect(boxesClash(a, box(10, 0, 10, 10), 0)).toBe(false);
  });

  it('move stops at contact, no tunnelling through a thin obstacle', () => {
    const a = box(0, 0, 10, 10);
    const wall = box(30, -50, 1, 100);
    expect(slideMove(a, { x: 100, y: 0 }, [wall], 5)).toEqual({ x: 15, y: 0 });
    expect(slideMove(a, { x: -100, y: 0 }, [wall], 5)).toEqual({ x: -100, y: 0 });
  });

  it('slides along the obstacle: the free axis keeps its move', () => {
    const a = box(0, 0, 10, 10);
    const wall = box(30, -50, 10, 100);
    const d = slideMove(a, { x: 100, y: 40 }, [wall], 5);
    expect(d).toEqual({ x: 15, y: 40 });
    // Passing beside a short obstacle: Y first lets X go further.
    const low = box(30, 0, 10, 10);
    const e = slideMove(a, { x: 100, y: 40 }, [low], 5);
    expect(e).toEqual({ x: 100, y: 40 });
    expect(boxesClash(moveBox(a, e), low, 5)).toBe(false);
  });

  it('an already clashing obstacle does not block (pull out)', () => {
    const a = box(0, 0, 10, 10);
    expect(slideMove(a, { x: 50, y: 0 }, [box(5, 0, 10, 10)], 5)).toEqual({ x: 50, y: 0 });
  });

  it('free spot: target when free, else nearest free spot', () => {
    const a = box(0, 0, 10, 10);
    expect(freeSpot(a, { x: 100, y: 0 }, [box(0, 0, 10, 10)], 5)).toEqual({ x: 100, y: 0 });
    const obs = [box(0, 0, 10, 10), box(15, 0, 10, 10)];
    const t = freeSpot(a, { x: 3, y: 3 }, obs, 5);
    const placed = moveBox(a, t);
    for (const o of obs) expect(boxesClash(placed, o, 5)).toBe(false);
  });
});

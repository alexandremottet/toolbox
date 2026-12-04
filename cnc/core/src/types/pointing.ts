import type { Vec2 } from './common';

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

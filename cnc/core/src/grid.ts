// Bed hole grid math and work-origin commands.
import { formatNumber as f } from './format';
import type { GridSettings, MachineSettings, Vec2 } from './types';

/** Machine XY (MPos) of hole (i, j), indices counted from `indexBase`. */
export function holeMachinePos(grid: GridSettings, i: number, j: number): Vec2 {
  return {
    x: grid.originX + grid.signX * (i - grid.indexBase) * grid.pitchX,
    y: grid.originY + grid.signY * (j - grid.indexBase) * grid.pitchY,
  };
}

/** Machine XY of the work origin: hole position plus fixture offset (unknown fixture = none). */
export function workOriginFromGrid(settings: MachineSettings, sel: { i: number; j: number; fixtureId: string | null }): Vec2 {
  const p = holeMachinePos(settings.grid, sel.i, sel.j);
  const fx = sel.fixtureId == null ? undefined : settings.fixtures.find((x) => x.id === sel.fixtureId);
  return fx ? { x: p.x + fx.dx, y: p.y + fx.dy } : p;
}

/** Sets G54 XY so that machine `pos` becomes work X0 Y0. */
export function setWorkOriginXYCommands(pos: Vec2): string[] {
  return [`G10 L2 P1 X${f(pos.x)} Y${f(pos.y)}`];
}

/** Current position becomes work 0 on the given axes. */
export function zeroHereCommands(axes: ('x' | 'y' | 'z')[]): string[] {
  const order = (['x', 'y', 'z'] as const).filter((a) => axes.includes(a));
  if (order.length === 0) return [];
  return [`G10 L20 P1 ${order.map((a) => `${a.toUpperCase()}0`).join(' ')}`];
}

/** Lifts near machine Z top, then rapids to machine XY. */
export function gotoMachineXYCommands(pos: Vec2): string[] {
  return ['G53 G0 Z-1', `G53 G0 X${f(pos.x)} Y${f(pos.y)}`];
}

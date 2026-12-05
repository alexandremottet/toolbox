// Bed hole grid math and work-origin commands.
import { formatNumber as f } from './format';
import type { GridSettings, MachineCoords, HomeCorner, MachineSettings, PointingMeta, Vec2 } from './types';

/** Machine XY (MPos) of hole (i, j), indices counted from `indexBase`; `home` is used by the 'home' reference. */
export function holeMachinePos(grid: GridSettings, i: number, j: number, home: Vec2 = { x: 0, y: 0 }): Vec2 {
  const dx = (i - grid.indexBase) * grid.pitchX;
  const dy = (j - grid.indexBase) * grid.pitchY;
  if (grid.reference === 'home') return { x: home.x + grid.signX * (grid.originX + dx), y: home.y + grid.signY * (grid.originY + dy) };
  return { x: grid.originX + grid.signX * dx, y: grid.originY + grid.signY * dy };
}

/** The grid follows the homing position but it is not known yet (or old data still waits for it to be converted). */
export function gridHomeMissing(settings: MachineSettings): boolean {
  return settings.grid.reference === 'home' && (!settings.machineHome || !!settings.grid.legacyMposOrigin);
}

/**
 * MPos where GRBL 1.1 ends homing, from `$$`: max side = −pull-off ($27), min side ($23 bit) = −max travel ($130/$131) + pull-off.
 * Wrong on builds with HOMING_FORCE_SET_ORIGIN (MPos 0 at home); the next real homing cycle replaces it.
 */
export function homeFromGrblSettings(grbl: Record<number, number>): (Vec2 & { z?: number }) | undefined {
  const mask = grbl[23];
  const pulloff = grbl[27];
  const tx = grbl[130];
  const ty = grbl[131];
  if (mask === undefined || pulloff === undefined || tx === undefined || ty === undefined) return undefined;
  const at = (bit: number, travel: number) => (mask & bit ? -Math.abs(travel) + pulloff : -pulloff);
  const tz = grbl[132];
  return tz === undefined ? { x: at(1, tx), y: at(2, ty) } : { x: at(1, tx), y: at(2, ty), z: at(4, tz) };
}

/** Home on the min side of an axis ($23 bit set) means holes are counted towards +. */
export function signsFromHomingMask(mask: number): { signX: 1 | -1; signY: 1 | -1 } {
  return { signX: mask & 1 ? 1 : -1, signY: mask & 2 ? 1 : -1 };
}

/** Grid settings to apply now that the machine is known: signs from $23, old raw-MPos origin converted to home distances. */
export function migrateGrid(settings: MachineSettings, homingMask: number | undefined): Partial<GridSettings> | null {
  const g = settings.grid;
  const patch: Partial<GridSettings> = {};
  if (g.cornerFromMachine && homingMask !== undefined) {
    const s = signsFromHomingMask(homingMask);
    if (s.signX !== g.signX || s.signY !== g.signY) Object.assign(patch, s);
  }
  const home = settings.machineHome;
  if (g.legacyMposOrigin && home) {
    const signX = patch.signX ?? g.signX;
    const signY = patch.signY ?? g.signY;
    patch.originX = signX * (g.legacyMposOrigin.x - home.x);
    patch.originY = signY * (g.legacyMposOrigin.y - home.y);
    patch.legacyMposOrigin = undefined;
  }
  return Object.keys(patch).length ? patch : null;
}

/** Origin values that put hole (indexBase, indexBase) at machine position `mpos`. */
export function teachGridOrigin(settings: MachineSettings, mpos: Vec2): Pick<GridSettings, 'originX' | 'originY'> {
  const g = settings.grid;
  if (g.reference === 'mpos') return { originX: mpos.x, originY: mpos.y };
  const home = settings.machineHome ?? { x: 0, y: 0 };
  return { originX: g.signX * (mpos.x - home.x), originY: g.signY * (mpos.y - home.y) };
}

/** Holes are counted away from the home corner: left/front home = +1 (X+ right, Y+ back). */
export function cornerSigns(c: HomeCorner): { signX: 1 | -1; signY: 1 | -1 } {
  return { signX: c === 'bl' || c === 'tl' ? 1 : -1, signY: c === 'bl' || c === 'br' ? 1 : -1 };
}

export function gridCorner(grid: Pick<GridSettings, 'signX' | 'signY'>): HomeCorner {
  return `${grid.signY === 1 ? 'b' : 't'}${grid.signX === 1 ? 'l' : 'r'}` as HomeCorner;
}

/** Machine XY of the work origin: hole position plus fixture offset (unknown fixture = none). */
export function workOriginFromGrid(settings: MachineSettings, sel: { i: number; j: number; fixtureId: string | null }): Vec2 {
  const p = holeMachinePos(settings.grid, sel.i, sel.j, settings.machineHome);
  const fx = sel.fixtureId == null ? undefined : settings.fixtures.find((x) => x.id === sel.fixtureId);
  return fx ? { x: p.x + fx.dx, y: p.y + fx.dy } : p;
}

/** Sets G54 XY so that machine `pos` becomes work X0 Y0. */
export function setWorkOriginXYCommands(pos: Vec2): string[] {
  return [`G10 L2 P1 X${f(pos.x)} Y${f(pos.y)}`];
}

/** Current position takes these work coordinates. */
export function setHereCommands(values: Partial<Record<'x' | 'y' | 'z', number>>): string[] {
  const words = (['x', 'y', 'z'] as const)
    .filter((a) => values[a] !== undefined && Number.isFinite(values[a]))
    .map((a) => `${a.toUpperCase()}${f(values[a]!)}`);
  return words.length ? [`G10 L20 P1 ${words.join(' ')}`] : [];
}

/** Current position becomes work 0 on the given axes. */
export function zeroHereCommands(axes: ('x' | 'y' | 'z')[]): string[] {
  const order = (['x', 'y', 'z'] as const).filter((a) => axes.includes(a));
  if (order.length === 0) return [];
  return [`G10 L20 P1 ${order.map((a) => `${a.toUpperCase()}0`).join(' ')}`];
}

/** keepZ: XY rapids stay at the current Z instead of lifting to the machine top first. */
export interface MoveOptions {
  keepZ?: boolean;
}

const lift = (o: MoveOptions): string[] => (o.keepZ ? [] : ['G53 G0 Z-1']);

/** Rapids to work coordinates (missing axis = unchanged); X/Y moves lift near machine Z top first unless keepZ, Z goes last. */
export function gotoWorkCommands(to: Partial<Record<'x' | 'y' | 'z', number>>, opts: MoveOptions = {}): string[] {
  const has = (a: 'x' | 'y' | 'z') => to[a] !== undefined && Number.isFinite(to[a]);
  const xy = (['x', 'y'] as const).filter(has);
  const out = xy.length ? [...lift(opts), `G90 G0 ${xy.map((a) => `${a.toUpperCase()}${f(to[a]!)}`).join(' ')}`] : [];
  return has('z') ? [...out, `G90 G0 Z${f(to.z!)}`] : out;
}

/** Rapids to work zero on the given axes. */
export function gotoWorkZeroCommands(axes: ('x' | 'y' | 'z')[], opts: MoveOptions = {}): string[] {
  return gotoWorkCommands(Object.fromEntries(axes.map((a) => [a, 0])), opts);
}

/** Lifts near machine Z top unless keepZ, then rapids to machine XY. */
export function gotoMachineXYCommands(pos: Vec2, opts: MoveOptions = {}): string[] {
  return [...lift(opts), `G53 G0 X${f(pos.x)} Y${f(pos.y)}`];
}

type JobMeta = Pick<PointingMeta, 'refHole' | 'workZero'> & Partial<Pick<PointingMeta, 'stock'>>;

/** Stock corner from the jig corner hole; pointings imported before `workZero` existed fall back to the stock corner nearest the hole. */
export function jobCornerOffset(meta: JobMeta): Vec2 {
  if (meta.workZero) return meta.workZero;
  const s = meta.stock;
  if (!s || s.w <= 0) return { x: 0, y: 0 };
  const near = (a: number, b: number) => (Math.abs(a) <= Math.abs(b) ? a : b);
  return { x: near(s.x, s.x + s.w), y: near(s.y, s.y + s.h) };
}

/** From the origin set by hand on the jig corner hole: rapid to the stock corner, which becomes work X0 Y0 (Z untouched). */
export function jobWorkZeroCommands(meta: JobMeta, opts: MoveOptions = {}): string[] {
  const o = jobCornerOffset(meta);
  return [...gotoWorkCommands({ x: o.x, y: o.y }, opts), ...zeroHereCommands(['x', 'y'])];
}

/** MPos of one axis as printed to the user; 'home' counts from the home (undefined when that axis's home is unknown). Display only. */
export function machineCoordDisplay(mpos: number, home: number | undefined, mode: MachineCoords): number | undefined {
  if (mode === 'grbl') return mpos;
  return home === undefined ? undefined : mpos - home;
}

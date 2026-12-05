import { describe, expect, it } from 'vitest';
import {
  cornerSigns,
  defaultSettings,
  gotoMachineXYCommands,
  gotoWorkZeroCommands,
  gotoWorkCommands,
  gridCorner,
  gridHomeMissing,
  holeMachinePos,
  jobCornerOffset,
  jobWorkZeroCommands,
  machineCoordDisplay,
  homeFromGrblSettings,
  migrateGrid,
  normalizeData,
  signsFromHomingMask,
  teachGridOrigin,
  setWorkOriginXYCommands,
  setHereCommands,
  workOriginFromGrid,
  zeroHereCommands,
} from '../src/index';

describe('grid', () => {
  it('measures holes from the recorded home, counted away from the home corner', () => {
    const s = { ...defaultSettings(), machineHome: { x: -298, y: -198, measured: true } };
    s.grid = { ...s.grid, originX: 20, originY: 10 };
    expect(holeMachinePos(s.grid, 1, 1, s.machineHome)).toEqual({ x: -278, y: -188 });
    expect(workOriginFromGrid(s, { i: 5, j: 3, fixtureId: null })).toEqual({ x: -78, y: -88 });
    expect(workOriginFromGrid(s, { i: 5, j: 3, fixtureId: s.fixtures[0]!.id })).toEqual({ x: -65.5, y: -75.5 });
    s.grid = { ...s.grid, ...cornerSigns('tr') };
    expect(workOriginFromGrid(s, { i: 2, j: 1, fixtureId: null })).toEqual({ x: -368, y: -208 });
    expect(gridHomeMissing(s)).toBe(false);
    expect(gridHomeMissing(defaultSettings())).toBe(true);
  });

  it('keeps raw MPos with the mpos reference', () => {
    const g = { ...defaultSettings().grid, reference: 'mpos' as const, signX: -1 as const, signY: -1 as const };
    expect(holeMachinePos(g, 5, 3, { x: 999, y: 999 })).toEqual({ x: -200, y: -100 });
    expect(holeMachinePos({ ...g, indexBase: 0, signX: 1, originX: 10 }, 2, 0)).toEqual({ x: 110, y: 0 });
  });

  it('maps the home corner to axis signs and back', () => {
    expect(cornerSigns('bl')).toEqual({ signX: 1, signY: 1 });
    expect(cornerSigns('br')).toEqual({ signX: -1, signY: 1 });
    expect(cornerSigns('tl')).toEqual({ signX: 1, signY: -1 });
    for (const c of ['bl', 'br', 'tl', 'tr'] as const) expect(gridCorner(cornerSigns(c))).toBe(c);
  });

  it('builds origin commands', () => {
    expect(setWorkOriginXYCommands({ x: -187.5, y: -87.5 })).toEqual(['G10 L2 P1 X-187.5 Y-87.5']);
    expect(zeroHereCommands(['z', 'x'])).toEqual(['G10 L20 P1 X0 Z0']);
    expect(zeroHereCommands([])).toEqual([]);
    expect(setHereCommands({ z: 12.5, x: -3 })).toEqual(['G10 L20 P1 X-3 Z12.5']);
    expect(setHereCommands({ y: NaN })).toEqual([]);
    expect(gotoMachineXYCommands({ x: -200, y: -100 })).toEqual(['G53 G0 Z-1', 'G53 G0 X-200 Y-100']);
    expect(gotoWorkZeroCommands(['z'])).toEqual(['G90 G0 Z0']);
    expect(gotoWorkCommands({ x: 12.5, z: 3 })).toEqual(['G53 G0 Z-1', 'G90 G0 X12.5', 'G90 G0 Z3']);
    expect(gotoWorkCommands({})).toEqual([]);
    expect(gotoWorkCommands({ x: 12.5, z: 3 }, { keepZ: true })).toEqual(['G90 G0 X12.5', 'G90 G0 Z3']);
    expect(gotoWorkZeroCommands(['x', 'y'], { keepZ: true })).toEqual(['G90 G0 X0 Y0']);
    expect(gotoMachineXYCommands({ x: 1, y: 2 }, { keepZ: true })).toEqual(['G53 G0 X1 Y2']);
    expect(gotoWorkZeroCommands(['y'])).toEqual(['G53 G0 Z-1', 'G90 G0 Y0']);
    expect(gotoWorkZeroCommands(['z', 'x', 'y'])).toEqual(['G53 G0 Z-1', 'G90 G0 X0 Y0', 'G90 G0 Z0']);
  });
});

describe('grid from the machine', () => {
  it('computes the homing position from $$', () => {
    expect(homeFromGrblSettings({ 23: 3, 27: 1, 130: 300, 131: 200 })).toEqual({ x: -299, y: -199 });
    expect(homeFromGrblSettings({ 23: 0, 27: 2, 130: 300, 131: 200 })).toEqual({ x: -2, y: -2 });
    expect(homeFromGrblSettings({ 23: 3, 27: 1 })).toBeUndefined();
    expect(homeFromGrblSettings({ 23: 3, 27: 1, 130: 300, 131: 200, 132: 80 })).toEqual({ x: -299, y: -199, z: -1 });
    expect(signsFromHomingMask(3)).toEqual({ signX: 1, signY: 1 });
    expect(signsFromHomingMask(0)).toEqual({ signX: -1, signY: -1 });
  });

  it('follows $23 unless a corner was picked, and converts an old raw-MPos origin', () => {
    const s = defaultSettings();
    expect(migrateGrid(s, 0)).toEqual({ signX: -1, signY: -1 });
    expect(migrateGrid({ ...s, grid: { ...s.grid, cornerFromMachine: false } }, 0)).toBeNull();
    const old = normalizeData({ version: 1, settings: { grid: { originX: -280, originY: -190, signX: -1, signY: -1 } } }).settings;
    expect(old.grid.legacyMposOrigin).toEqual({ x: -280, y: -190 });
    expect(gridHomeMissing({ ...old, machineHome: { x: -299, y: -199, measured: true } })).toBe(true);
    expect(migrateGrid({ ...old, machineHome: { x: -299, y: -199, measured: true } }, 3)).toEqual({
      signX: 1,
      signY: 1,
      originX: 19,
      originY: 9,
      legacyMposOrigin: undefined,
    });
    expect(normalizeData({ version: 1, settings: { grid: { originX: 0, originY: 0 } } }).settings.grid.legacyMposOrigin).toBeUndefined();
  });

  it('teaches the first hole from the current position', () => {
    const s = { ...defaultSettings(), machineHome: { x: -299, y: -199, measured: true } };
    expect(teachGridOrigin(s, { x: -279, y: -184 })).toEqual({ originX: 20, originY: 15 });
    expect(teachGridOrigin({ ...s, grid: { ...s.grid, reference: 'mpos' } }, { x: -279, y: -184 })).toEqual({ originX: -279, originY: -184 });
  });
});

describe('job work zero', () => {
  const s = { ...defaultSettings(), machineHome: { x: -298, y: -198, measured: true } };
  s.grid = { ...s.grid, originX: 20, originY: 10, signX: 1 as const, signY: 1 as const, reference: 'home' as const };

  it('falls back to the stock corner nearest the hole for pointings imported without workZero', () => {
    const stock = { x: 25, y: 25, w: 200, h: 150 };
    expect(jobCornerOffset({ refHole: { i: 2, j: 3 }, stock })).toEqual({ x: 25, y: 25 });
    expect(jobCornerOffset({ refHole: { i: 2, j: 3 }, stock: { x: -225, y: 25, w: 200, h: 150 } })).toEqual({ x: -25, y: 25 });
    expect(jobCornerOffset({ refHole: { i: 2, j: 3 }, workZero: { x: 1, y: 2 }, stock })).toEqual({ x: 1, y: 2 });
    expect(jobCornerOffset({ refHole: { i: 2, j: 3 } })).toEqual({ x: 0, y: 0 });
  });

  it('moves from the current origin to the stock corner and zeroes XY there, Z untouched', () => {
    expect(jobWorkZeroCommands({ refHole: { i: 1, j: 1 }, workZero: { x: 10, y: 5 } })).toEqual(['G53 G0 Z-1', 'G90 G0 X10 Y5', 'G10 L20 P1 X0 Y0']);
    expect(jobWorkZeroCommands({ refHole: { i: 1, j: 1 }, workZero: { x: 10, y: 5 } }, { keepZ: true })).toEqual(['G90 G0 X10 Y5', 'G10 L20 P1 X0 Y0']);
    expect(jobWorkZeroCommands({ refHole: { i: 1, j: 1 }, workZero: { x: 10, y: 5 } }).some((l) => l.startsWith('G10 L2 '))).toBe(false);
  });

  it('keeps the work zero and attached .nc names through normalizeData', () => {
    const d = normalizeData({
      version: 1,
      pointings: [{ id: 'p1', name: 'Tod', graph: { nodes: [], edges: [] } }],
      pointingMeta: { p1: { refHole: { i: 2, j: 3 }, thickness: 4, stock: { x: 0, y: 0, w: 250, h: 180 }, screws: [], pitch: 50, workZero: { x: 24.7, y: -24.7 } } },
      jobFiles: { p1: ['a.nc', 'a.nc', '', 3], ghost: ['b.nc'] },
    });
    expect(d.pointingMeta.p1!.workZero).toEqual({ x: 24.7, y: -24.7 });
    expect(d.jobFiles).toEqual({ p1: ['a.nc'] });
  });

  it('prints machine coordinates raw, or counted from the home when it is known', () => {
    expect(machineCoordDisplay(-290, -300, 'grbl')).toBe(-290);
    expect(machineCoordDisplay(-290, -300, 'home')).toBe(10);
    expect(machineCoordDisplay(-300, -300, 'home')).toBe(0);
    expect(machineCoordDisplay(-290, undefined, 'home')).toBeUndefined();
  });

  it('keeps raw machine coordinates for old saves', () => {
    expect(normalizeData({ version: 1, settings: { safeZ: 5 } }).settings.machineCoords).toBe('grbl');
    expect(normalizeData({ version: 1, settings: { machineCoords: 'home' } }).settings.machineCoords).toBe('home');
    expect(normalizeData({ version: 1, settings: { machineCoords: 'x' } }).settings.machineCoords).toBe('grbl');
  });
});

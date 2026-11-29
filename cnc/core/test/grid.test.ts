import { describe, expect, it } from 'vitest';
import { defaultSettings, gotoMachineXYCommands, holeMachinePos, setWorkOriginXYCommands, workOriginFromGrid, zeroHereCommands } from '../src/index';

describe('grid', () => {
  it('computes hole and fixture positions', () => {
    const s = defaultSettings();
    expect(holeMachinePos(s.grid, 1, 1)).toEqual({ x: 0, y: 0 });
    expect(holeMachinePos(s.grid, 5, 3)).toEqual({ x: -200, y: -100 });
    expect(workOriginFromGrid(s, { i: 5, j: 3, fixtureId: null })).toEqual({ x: -200, y: -100 });
    expect(workOriginFromGrid(s, { i: 5, j: 3, fixtureId: s.fixtures[0]!.id })).toEqual({ x: -187.5, y: -87.5 });
    expect(holeMachinePos({ ...s.grid, indexBase: 0, signX: 1, originX: 10 }, 2, 0)).toEqual({ x: 110, y: 0 });
  });

  it('builds origin commands', () => {
    expect(setWorkOriginXYCommands({ x: -187.5, y: -87.5 })).toEqual(['G10 L2 P1 X-187.5 Y-87.5']);
    expect(zeroHereCommands(['z', 'x'])).toEqual(['G10 L20 P1 X0 Z0']);
    expect(zeroHereCommands([])).toEqual([]);
    expect(gotoMachineXYCommands({ x: -200, y: -100 })).toEqual(['G53 G0 Z-1', 'G53 G0 X-200 Y-100']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  alarmCode,
  defaultSettings,
  describeResponse,
  freeingMoves,
  invertAxisCommands,
  isCriticalAlarm,
  jogCommand,
  jogGuard,
  limitAxes,
  parseGrblSettings,
  parseStatus,
  probeZCommands,
  recoveryLines,
  stuckAxes,
  towardSwitch,
} from '../src/index';

describe('grbl', () => {
  it('parses $$ settings and flips an axis in $3 and $23', () => {
    expect(parseGrblSettings(['$3=0', 'ok', '$23=3', '$110=2500.000', '$3=2'])).toEqual({ 3: 2, 23: 3, 110: 2500 });
    expect(invertAxisCommands('x', 0, 3)).toEqual(['$3=1', '$23=2', '$$']);
    expect(invertAxisCommands('z', 5, 0)).toEqual(['$3=1', '$23=4', '$$']);
  });

  it('parses MPos with WCO', () => {
    expect(parseStatus('<Idle|MPos:1.000,2.000,3.000|FS:0,0|WCO:0.500,1.000,-2.000>')).toEqual({
      state: 'Idle',
      mpos: { x: 1, y: 2, z: 3 },
      wpos: { x: 0.5, y: 1, z: 5 },
      wco: { x: 0.5, y: 1, z: -2 },
      feed: 0,
      spindle: 0,
      pins: '',
    });
  });

  it('parses WPos, sub-state, pins and carries the previous WCO', () => {
    const s = parseStatus('<Hold:0|WPos:1.000,1.000,1.000|Bf:15,128|FS:500,8000|Pn:PZ>', { x: 10, y: 20, z: 30 });
    expect(s).toMatchObject({ state: 'Hold', sub: 0, mpos: { x: 11, y: 21, z: 31 }, wco: { x: 10, y: 20, z: 30 }, feed: 500, spindle: 8000, pins: 'PZ' });
  });

  it('handles F:, unknown states, missing fields and non-status lines', () => {
    expect(parseStatus('<Run|MPos:0,0,0|F:250>')).toMatchObject({ state: 'Run', feed: 250, spindle: 0 });
    expect(parseStatus('<Weird|MPos:1,2,3>')?.state).toBe('Unknown');
    expect(parseStatus('<Alarm>')).toMatchObject({ state: 'Alarm', mpos: { x: 0, y: 0, z: 0 } });
    expect(parseStatus('ok')).toBeNull();
  });

  it('builds jog and probe commands', () => {
    expect(jogCommand({ x: 1, y: 0, z: -0.1 }, 2000)).toBe('$J=G91 G21 X1 Z-0.1 F2000');
    expect(jogCommand({ y: 0 }, 500)).toBe('');
    expect(probeZCommands(defaultSettings().probe)).toEqual([
      'G91',
      'G38.2 Z-30 F100',
      'G0 Z2',
      'G38.2 Z-3 F25',
      'G90',
      'G10 L20 P1 Z20',
      'G0 Z25',
    ]);
  });

  it('describes errors and alarms', () => {
    expect(describeResponse('error:22')).toBe('Erreur 22 : Avance F non définie');
    expect(describeResponse('ALARM:5')).toBe('Alarme 5 : Palpage : aucun contact');
    expect(describeResponse('error:99')).toBe('Erreur 99 : inconnue');
    expect(describeResponse('ok')).toBeUndefined();
  });
});

describe('jog off a limit switch', () => {
  const base = { pins: '', lastJog: {} };

  it('only lets the stuck axis move away from its switch', () => {
    const input = { ...base, state: 'Alarm' as const, pins: 'X', alarm: 1, lastJog: { x: -1 as const }, lastAxis: 'x' as const };
    expect(limitAxes('XZP')).toEqual(['x', 'z']);
    expect(jogGuard('x', 1, input)).toEqual({ ok: true, recover: true });
    expect(jogGuard('x', -1, input)).toMatchObject({ ok: false, reason: expect.stringMatching(/seul X\+/) });
    expect(jogGuard('y', 1, input)).toMatchObject({ ok: false, reason: expect.stringMatching(/dégagez d’abord X\+/) });
    expect(freeingMoves(input)).toEqual(['X+']);
  });

  it('falls back to the homing side, then to the last jogged axis after ALARM:1', () => {
    expect(towardSwitch('y', { ...base, homingMask: 3 })).toBe(-1);
    expect(towardSwitch('z', { ...base, homingMask: 3 })).toBe(1);
    expect(towardSwitch('x', base)).toBeUndefined();
    expect(stuckAxes({ ...base, alarm: 1, lastAxis: 'y' })).toEqual(['y']);
    expect(jogGuard('x', 1, { ...base, state: 'Alarm' })).toEqual({ ok: true, recover: true });
    expect(jogGuard('x', 1, { ...base, state: 'Idle' })).toEqual({ ok: true, recover: false });
  });

  it('turns limits off only while a switch is pressed', () => {
    expect(recoveryLines(true, { 20: 1, 21: 1 })).toEqual({ lines: ['$21=0', '$20=0', '$X'], restore: ['$21=1', '$20=1'] });
    expect(recoveryLines(true, { 20: 0, 21: 1 })).toEqual({ lines: ['$21=0', '$X'], restore: ['$21=1'] });
    expect(recoveryLines(false, { 21: 1 })).toEqual({ lines: ['$X'], restore: [] });
    expect(alarmCode('ALARM:1')).toBe(1);
    expect(isCriticalAlarm(2)).toBe(true);
    expect(isCriticalAlarm(9)).toBe(false);
  });
});

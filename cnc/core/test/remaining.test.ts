import { describe, expect, it } from 'vitest';
import { analyzeGcode, profileAt, remainingMs, type JobInfo, type RunProfile } from '../src';

const job = (over: Partial<JobInfo>): JobInfo => ({ state: 'running', name: 'a', acked: 0, total: 4, ...over });
// 4 lines, the last run took 10 s per line.
const profile: RunProfile = { total: 4, marks: [10_000, 20_000, 30_000, 40_000] };
// A first line that does not move, then three 100 mm moves at 600 mm/min: 10 s each.
const path = analyzeGcode('G0 X0 Y0 Z0\nG1 X100 F600\nG1 X200\nG1 X300').path;

describe('remaining time', () => {
  it('reads the last run between its marks', () => {
    expect(profileAt(profile, 0)).toBe(0);
    expect(profileAt(profile, 1)).toBe(10_000);
    expect(profileAt(profile, 4)).toBe(40_000);
    expect(profileAt({ total: 8, marks: [10_000, 20_000] }, 2)).toBe(5_000);
  });

  it('is what the last run still had to do from this line', () => {
    expect(remainingMs(job({ acked: 1 }), { profile, path })).toEqual({ ms: 30_000, measured: true });
    expect(remainingMs(job({ acked: 4, state: 'paused' }), { profile })).toEqual({ ms: 0, measured: true });
  });

  it('ignores the run of another program length', () => {
    expect(remainingMs(job({ total: 5 }), { profile })).toBeNull();
    expect(remainingMs(job({ acked: 2 }), { profile: { total: 9, marks: [1] }, path })).toEqual({ ms: 20_000, measured: false });
  });

  it('falls back to the estimate, corrected by the pace seen so far', () => {
    expect(remainingMs(job({ acked: 2 }), { path })).toEqual({ ms: 20_000, measured: false });
    // 20 s of program took 30 s: the 10 s left become 15 s.
    expect(remainingMs(job({ acked: 3, activeMs: 30_000 }), { path })?.ms).toBeCloseTo(15_000, 0);
    expect(remainingMs(job({ acked: 3 }), { path, elapsedMs: 30_000 })?.ms).toBeCloseTo(15_000, 0);
  });

  it('bounds the correction and waits for enough of the program', () => {
    expect(remainingMs(job({ acked: 3, activeMs: 900_000 }), { path })?.ms).toBeCloseTo(40_000, 0);
    expect(remainingMs(job({ acked: 1, activeMs: 900_000 }), { path })?.ms).toBe(30_000);
  });

  it('measures the pace of a resumed job from its start line', () => {
    // Resumed at line 1: 20 s of program done since, in 40 s.
    expect(remainingMs(job({ acked: 9, activeMs: 40_000 }), { path, line: 3, startLine: 1 })?.ms).toBeCloseTo(20_000, 0);
  });

  it('says nothing once the job is over or without a source', () => {
    expect(remainingMs(job({ state: 'done', acked: 4 }), { profile, path })).toBeNull();
    expect(remainingMs(job({ acked: 1 }), {})).toBeNull();
  });
});

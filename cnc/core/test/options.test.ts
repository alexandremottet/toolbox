import { describe, expect, it } from 'vitest';
import { defaultData, normalizeData, resolveOptions, withOption } from '../src';

describe('machine options', () => {
  it('cuts the spindle in pause and keeps Z by default', () => {
    expect(defaultData().settings.options).toEqual({ pauseSpindle: true, keepZ: true });
  });

  it('takes each option from control, then project, then the global settings', () => {
    const settings = { options: { pauseSpindle: true, keepZ: true } };
    expect(resolveOptions(settings)).toEqual({ values: { pauseSpindle: true, keepZ: true }, from: { pauseSpindle: 'global', keepZ: 'global' } });
    const project = { options: { keepZ: false } };
    expect(resolveOptions(settings, project)).toEqual({ values: { pauseSpindle: true, keepZ: false }, from: { pauseSpindle: 'global', keepZ: 'project' } });
    expect(resolveOptions(settings, project, { keepZ: true, pauseSpindle: false })).toEqual({ values: { pauseSpindle: false, keepZ: true }, from: { pauseSpindle: 'control', keepZ: 'control' } });
    expect(withOption({ keepZ: false }, 'keepZ', undefined)).toEqual({});
  });

  it('normalizes stored options, dropping anything not boolean', () => {
    const raw = JSON.parse(JSON.stringify(defaultData()));
    raw.settings.options = { pauseSpindle: false, keepZ: 'yes' };
    raw.projects = [{ id: 'p1', name: 'P', options: { keepZ: false, other: true } }, { id: 'p2', name: 'Q', options: 'x' }];
    const d = normalizeData(raw);
    expect(d.settings.options).toEqual({ pauseSpindle: false, keepZ: true });
    expect(d.projects[0]!.options).toEqual({ keepZ: false });
    expect(d.projects[1]!.options).toBeUndefined();
  });
});

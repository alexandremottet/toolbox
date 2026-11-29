import { describe, expect, it } from 'vitest';
import { PREP_KEY, createPrepStore, normalizePrepData, newPrepProject } from '../src/shared/data';
import { memoryKv, seededProject } from './helpers';

describe('prep data', () => {
  it('uses its own storage key', () => {
    expect(PREP_KEY).toBe('cnc-prep-data');
    expect(PREP_KEY).not.toBe('cnc-data');
  });

  it('normalizes garbage to a usable, empty state', () => {
    for (const raw of [null, 42, 'x', [], {}, { version: 2, projects: [] }]) expect(normalizePrepData(raw)).toEqual({ version: 1, projects: [] });
  });

  it('keeps valid projects and repairs or drops invalid fields', () => {
    const good = seededProject();
    const raw = {
      version: 1,
      projects: [
        { ...good, params: { ...good.params, pitch: 'abc', maxW: -5, minTotal: 1e12 }, stockMode: 'weird', stockRect: { x: 1, y: 2, w: -3, h: 4 }, disabledScrews: ['1,2', 'bad', 7] },
        { name: 'no id' },
        { ...good, parts: [{ id: 'p', name: 'bad', contours: [[{ x: 1, y: 1 }]] }, ...good.parts], instances: [...good.instances, { id: 'z', partId: 'ghost', x: 0, y: 0, rotation: 0 }] },
        'junk',
      ],
    };
    const out = normalizePrepData(raw);
    expect(out.projects).toHaveLength(1);
    const p = out.projects[0]!;
    expect(p.params.pitch).toBe(50);
    expect(p.params.maxW).toBe(1);
    expect(p.params.minTotal).toBe(1000);
    expect(p.stockMode).toBe('grid');
    expect(p.stockRect).toBeNull();
    expect(p.disabledScrews).toEqual(['1,2']);
    expect(p.parts.map((x) => x.id)).toEqual(['part1']);
  });

  it('screw footprint and fill fields: auto when missing or bad, kept when valid', () => {
    const good = seededProject();
    const load = (params: object, extra: object = {}) => normalizePrepData({ version: 1, projects: [{ ...good, ...extra, params: { ...good.params, ...params } }] }).projects[0]!;
    const d = load({ screwFootprint: 'x', fillX: Infinity, fillW: -1 }, { layoutMode: 'weird' });
    expect(d.params.screwFootprint).toBeNull();
    expect(d.params.fillX).toBeNull();
    expect(d.params.fillW).toBe(1);
    expect(d.layoutMode).toBe('quantity');
    expect(load({ screwFootprint: -3 }).params.screwFootprint).toBeNull();
    expect(load({ screwFootprint: 1e9 }).params.screwFootprint).toBeNull();
    const k = load({ screwFootprint: 30, fillW: 400, fillH: 200, fillX: 12.5, fillY: -10 }, { layoutMode: 'fill' });
    expect(k.params).toMatchObject({ screwFootprint: 30, fillW: 400, fillH: 200, fillX: 12.5, fillY: -10 });
    expect(k.layoutMode).toBe('fill');
    const legacy = { ...good, params: { ...good.params } } as Record<string, unknown>;
    delete (legacy.params as Record<string, unknown>).screwFootprint;
    delete legacy.layoutMode;
    const l = normalizePrepData({ version: 1, projects: [legacy] }).projects[0]!;
    expect(l.params.screwFootprint).toBeNull();
    expect(l.layoutMode).toBe('quantity');
  });

  it('fixing, manual screws and manual mode: repaired when bad, kept when valid', () => {
    const good = seededProject();
    const load = (extra: object) => normalizePrepData({ version: 1, projects: [{ ...good, ...extra }] }).projects[0]!;
    const bad = load({ fixing: { kind: 'weird', minTotal: 'x' }, manualScrews: ['1,2', '1,2', 'nope', 3], layoutMode: 'manual' });
    expect(bad.fixing).toEqual({ kind: 'full', minTotal: 1, variantId: '', label: '' });
    expect(bad.manualScrews).toEqual(['1,2']);
    expect(bad.layoutMode).toBe('manual');
    const ok = load({ fixing: { kind: 'few', minTotal: 2, variantId: 'B2', label: 'Grille, peu de vis (≥ 2)' } });
    expect(ok.fixing).toEqual({ kind: 'few', minTotal: 2, variantId: 'B2', label: 'Grille, peu de vis (≥ 2)' });
    const legacy = { ...good } as Record<string, unknown>;
    delete legacy.fixing;
    delete legacy.manualScrews;
    const l = normalizePrepData({ version: 1, projects: [legacy] }).projects[0]!;
    expect(l.fixing.kind).toBe('full');
    expect(l.manualScrews).toEqual([]);
  });

  it('drops a pointing template id that is not in the project', () => {
    const p = { ...newPrepProject('a'), pointing: { ...newPrepProject('a').pointing, templateId: 'nope' } };
    expect(normalizePrepData({ version: 1, projects: [p] }).projects[0]!.pointing.templateId).toBeNull();
  });

  it('round-trips through the store under the prep key only', async () => {
    const kv = memoryKv();
    const store = createPrepStore(kv);
    expect((await store.load()).projects).toEqual([]);
    const p = seededProject();
    await store.save({ version: 1, projects: [p] });
    expect([...kv.map.keys()]).toEqual([PREP_KEY]);
    expect((await store.load()).projects[0]!.parts[0]!.name).toBe('Plaque');
  });

  it('survives untrusted stored content', async () => {
    const store = createPrepStore(memoryKv({ version: 1, projects: [{ id: 'a', parts: 'oops', templates: [{ id: 't', graph: 5 }] }] }));
    const d = await store.load();
    expect(d.projects[0]!.parts).toEqual([]);
    expect(d.projects[0]!.templates).toHaveLength(1);
  });
});

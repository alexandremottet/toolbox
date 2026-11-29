import { describe, expect, it } from 'vitest';
import {
  allTemplates,
  defaultData,
  deletePointing,
  describeAction,
  exportProgramFile,
  findTemplate,
  importLibraryProgram,
  importPointing,
  newTemplate,
  normalizeData,
  parseProgramFile,
  runTemplateAction,
  type CncData,
  type PointingMeta,
  type Template,
} from '../src/index';

const meta: PointingMeta = { refHole: { i: 2, j: 3 }, thickness: 18, stock: { x: -60, y: -60, w: 220, h: 170 }, screws: [{ x: 0, y: 0 }, { x: 50, y: 0 }], pitch: 50 };

function pointing(name = 'Pointage vis brut', projectId = 'prep1'): Template {
  return { ...newTemplate(name), kind: 'pointing', origin: { app: 'prep', projectId, projectName: 'Plaque', generatedAt: 1000, sourceKey: '0,0;1,0' } };
}

const edit = (d: CncData, id: string, name: string, at: number): CncData => ({ ...d, pointings: d.pointings.map((p) => (p.id === id ? { ...p, name, updatedAt: at } : p)) });

describe('program file', () => {
  it('round-trips a pointing with its meta, without local import state', () => {
    const t = { ...pointing(), importedAt: 5 };
    const f = parseProgramFile(exportProgramFile(t, meta));
    const { importedAt: _i, ...expected } = t;
    expect(f).toEqual({ program: expected, meta });
    expect(JSON.parse(exportProgramFile(t, meta))).toMatchObject({ kind: 'cnc-program', version: 1 });
  });

  it('round-trips a normal program without kind or meta', () => {
    const t = newTemplate('Perçage');
    expect(parseProgramFile(exportProgramFile(t))).toEqual({ program: t });
  });

  it('rejects garbage and drops invalid origin / meta / kind', () => {
    expect(() => parseProgramFile('nope')).toThrow(/JSON illisible/);
    expect(() => parseProgramFile('{"kind":"cnc-project","version":1}')).toThrow(/pas un programme/);
    expect(() => parseProgramFile('{"kind":"cnc-program","version":2,"program":{}}')).toThrow(/version/);
    expect(() => parseProgramFile('{"kind":"cnc-program","version":1,"program":{"name":"x"}}')).toThrow(/sans identifiant/);
    const raw = { kind: 'cnc-program', version: 1, program: { id: 't', kind: 'weird', origin: { app: 'other', projectId: 'p', generatedAt: 1 } }, meta };
    const f = parseProgramFile(JSON.stringify(raw));
    expect(f.program.kind).toBeUndefined();
    expect(f.program.origin).toBeUndefined();
    expect(f.meta).toBeUndefined();
    const bad = parseProgramFile(JSON.stringify({ ...raw, program: { id: 't', kind: 'pointing', origin: { app: 'prep', projectId: '', generatedAt: 1 } }, meta: { ...meta, pitch: 0 } }));
    expect(bad.program.kind).toBe('pointing');
    expect(bad.program.origin).toBeUndefined();
    expect(bad.meta).toBeUndefined();
  });
});

describe('data migration', () => {
  it('old data gets empty pointings; pointings and meta are normalized', () => {
    const old = JSON.parse(JSON.stringify(defaultData()));
    delete old.pointings;
    delete old.pointingMeta;
    const d = normalizeData(old);
    expect(d.pointings).toEqual([]);
    expect(d.pointingMeta).toEqual({});
    expect(d.library).toEqual(old.library);

    const p = pointing();
    const n = normalizeData({ ...old, pointings: [p, { ...p, name: 'dup' }, { name: 'sans id' }, { ...newTemplate('x'), id: 'n' }], pointingMeta: { [p.id]: meta, n: { bad: 1 }, ghost: meta } });
    expect(n.pointings.map((t) => t.id)).toEqual([p.id, 'n']);
    expect(n.pointings[1]!.kind).toBe('pointing');
    expect(n.pointingMeta).toEqual({ [p.id]: meta });
  });

  it('keeps runTemplate bindings and the pointings scope', () => {
    const d = defaultData();
    d.settings.keymap.push(
      { ...d.settings.keymap[0]!, id: 'b1', code: 'KeyR', action: { kind: 'runTemplate', projectId: null, templateId: 't1' } },
      { ...d.settings.keymap[0]!, id: 'b2', code: 'KeyS', action: { kind: 'runTemplate', projectId: null, templateId: 't2', scope: 'pointings' } },
      { ...d.settings.keymap[0]!, id: 'b3', code: 'KeyU', action: { kind: 'runTemplate', projectId: 'p', templateId: 't3', scope: 'pointings' } },
    );
    const n = normalizeData(JSON.parse(JSON.stringify(d)));
    expect(n.settings.keymap.find((b) => b.id === 'b1')!.action).toEqual({ kind: 'runTemplate', projectId: null, templateId: 't1' });
    expect(n.settings.keymap.find((b) => b.id === 'b2')!.action).toEqual({ kind: 'runTemplate', projectId: null, templateId: 't2', scope: 'pointings' });
    expect(n.settings.keymap.some((b) => b.id === 'b3')).toBe(false);
  });
});

describe('importPointing', () => {
  it('adds, then replaces an untouched copy silently, keeping the id', () => {
    const a = importPointing(defaultData(), pointing('V1'), meta, undefined, 10);
    expect(a.status).toBe('added');
    const id = a.data.pointings[0]!.id;
    expect(a.data.pointingMeta[id]).toEqual(meta);
    const b = importPointing(a.data, pointing('V2'), undefined, undefined, 20);
    expect(b.status).toBe('replaced');
    expect(b.data.pointings.map((p) => [p.id, p.name])).toEqual([[id, 'V2']]);
    expect(b.data.pointingMeta[id]).toBeUndefined();
  });

  it('other Prépa projects are added side by side', () => {
    const a = importPointing(defaultData(), pointing('A', 'p1'), meta, undefined, 10);
    const b = importPointing(a.data, pointing('B', 'p2'), meta, undefined, 20);
    expect(b.status).toBe('added');
    expect(b.data.pointings).toHaveLength(2);
  });

  it('detects an edited copy and applies each decision', () => {
    const a = importPointing(defaultData(), pointing('V1'), meta, undefined, 10);
    const id = a.data.pointings[0]!.id;
    const edited = edit(a.data, id, 'Ma version', 15);
    const c = importPointing(edited, pointing('V2'), meta, undefined, 20);
    expect(c.status).toBe('conflict');
    if (c.status === 'conflict') expect(c.existing.name).toBe('Ma version');
    expect(c.data).toBe(edited);

    const keep = importPointing(edited, pointing('V2'), meta, 'keep', 20);
    expect(keep.status).toBe('kept');
    expect(keep.data.pointings.map((p) => p.name)).toEqual(['Ma version']);

    const rep = importPointing(edited, pointing('V2'), meta, 'replace', 20);
    expect(rep.status).toBe('replaced');
    expect(rep.data.pointings.map((p) => [p.id, p.name])).toEqual([[id, 'V2']]);

    const both = importPointing(edited, pointing('V2'), meta, 'both', 20);
    expect(both.status).toBe('both');
    expect(both.data.pointings.map((p) => p.name)).toEqual(['Ma version', 'V2 (Prépa)']);
    const copy = both.data.pointings[1]!;
    expect(copy.id).not.toBe(id);
    expect(both.data.pointingMeta[copy.id]).toEqual(meta);
    // next untouched re-import replaces the fresh copy, not the user's version
    const again = importPointing(both.data, pointing('V3'), meta, undefined, 30);
    expect(again.status).toBe('replaced');
    expect(again.data.pointings.map((p) => p.name)).toEqual(['Ma version', 'V3']);
  });

  it('deletes with its meta', () => {
    const a = importPointing(defaultData(), pointing(), meta, undefined, 10);
    const id = a.data.pointings[0]!.id;
    const d = deletePointing(a.data, id);
    expect(d.pointings).toEqual([]);
    expect(d.pointingMeta).toEqual({});
  });
});

describe('library program import and pickers', () => {
  it('adds or replaces by id in the library, origin kept', () => {
    const t = { ...newTemplate('Perçage'), origin: pointing().origin! };
    const a = importLibraryProgram(defaultData(), t);
    expect(a.replaced).toBe(false);
    expect(a.data.library.at(-1)).toEqual(t);
    expect(importLibraryProgram(a.data, { ...t, name: 'B' }).replaced).toBe(true);
  });

  it('pointings are found, listed and described', () => {
    const d = importPointing(defaultData(), pointing('Pt'), meta, undefined, 10).data;
    const t = d.pointings[0]!;
    expect(findTemplate(d, null, t.id, 'pointings')).toEqual({ template: t, project: null, pointing: true });
    expect(findTemplate(d, null, t.id)).toBeUndefined();
    expect(allTemplates(d).at(-1)).toEqual({ template: t, project: null, pointing: true });
    const action = runTemplateAction(allTemplates(d).at(-1)!);
    expect(action).toEqual({ kind: 'runTemplate', projectId: null, templateId: t.id, scope: 'pointings' });
    expect(describeAction(action, d)).toBe('Lancer « Pt » — Pointages');
  });
});

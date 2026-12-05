import { describe, expect, it } from 'vitest';
import {
  KEY_ACTIONS,
  bindingFromEvent,
  comboLabel,
  defaultData,
  defaultKeymap,
  describeAction,
  findTemplate,
  keymapConflicts,
  matchBinding,
  autoSwatchId,
  keyFill,
  actionChoices,
  findProgram,
  normalizeAction,
  normalizeData,
  shortActionLabel,
  swapKeys,
  newProject,
  newTemplate,
} from '../src/index';
import type { KeyBinding } from '../src/index';

const ev = (code: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {}) => ({
  code,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});

describe('keys', () => {
  it('lists every action once', () => {
    expect(KEY_ACTIONS.map((a) => a.kind)).toEqual([
      'jog', 'step', 'jogMode', 'jogCancel', 'home', 'unlock', 'probe', 'holdResume', 'stop', 'zero',
      'setWork', 'gotoZero', 'goto', 'gridHole', 'runTemplate', 'pickTemplate', 'runProgram', 'pickProgram', 'pickAny', 'stepProject', 'workZero', 'gridOrigin',
    ]);
    expect(KEY_ACTIONS.filter((a) => !a.confirmAllowed).map((a) => a.kind)).toEqual(['jogMode', 'jogCancel', 'holdResume', 'stop', 'pickTemplate', 'pickProgram', 'pickAny', 'stepProject', 'gridOrigin']);
    expect(KEY_ACTIONS.filter((a) => a.wizard).map((a) => a.kind)).toEqual(['stepProject', 'gridOrigin']);
  });

  it('keeps every sample through normalization', () => {
    for (const a of KEY_ACTIONS.filter((x) => x.kind !== 'runTemplate' && x.kind !== 'runProgram')) expect(normalizeAction(JSON.parse(JSON.stringify(a.sample)))).toEqual(a.sample);
  });

  it('normalizes the parameterized machine actions', () => {
    expect(normalizeAction({ kind: 'goto', to: { x: 10, y: 'a', z: Infinity } })).toEqual({ kind: 'goto', to: { x: 10 } });
    expect(normalizeAction({ kind: 'goto', to: {} })).toBeUndefined();
    expect(normalizeAction({ kind: 'setWork', values: { z: 5 } })).toEqual({ kind: 'setWork', values: { z: 5 } });
    expect(normalizeAction({ kind: 'gotoZero', axes: ['z', 'x', 'q'] })).toEqual({ kind: 'gotoZero', axes: ['x', 'z'] });
    expect(normalizeAction({ kind: 'gridHole', i: 2, j: 3, fixtureId: '', mode: 'nope' })).toEqual({ kind: 'gridHole', i: 2, j: 3, fixtureId: null, mode: 'both' });
    expect(normalizeAction({ kind: 'gridHole', i: 1.5, j: 3 })).toBeUndefined();
    expect(normalizeAction({ kind: 'toString' })).toBeUndefined();
    expect(normalizeAction({ kind: 'zero', axes: 'ask' })).toEqual({ kind: 'zero', axes: 'ask' });
    expect(normalizeAction({ kind: 'runProgram', fileId: 'f1', name: 'a.nc' })).toEqual({ kind: 'runProgram', fileId: 'f1', name: 'a.nc' });
  });

  it('lists choices at the press of a key', () => {
    const data = defaultData();
    const programs = [{ id: 'f1', name: 'cadre.nc', lineCount: 120, seconds: 600, dangers: 1, noCode: false }];
    const env = { data, programs };
    expect(actionChoices({ kind: 'gotoZero', axes: ['x'] }, env)).toBeNull();
    const axes = actionChoices({ kind: 'gotoZero', axes: 'ask' }, env)!;
    expect(axes.items.map((c) => c.label)).toEqual(['X', 'Y', 'Z', 'XY', 'XZ', 'YZ', 'XYZ']);
    expect(axes.items[4]!.action).toEqual({ kind: 'gotoZero', axes: ['x', 'z'] });
    const files = actionChoices({ kind: 'pickProgram' }, env)!;
    expect(files.items).toEqual([{ id: 'f1', label: 'cadre.nc', sub: '120 lignes · ≈ 10 min · ⚠ 1 alerte', action: { kind: 'runProgram', fileId: 'f1', name: 'cadre.nc' } }]);
    expect(actionChoices({ kind: 'pickProgram' }, { data, programs: [] })!.items).toEqual([]);
    expect(findProgram(programs, { fileId: 'old', name: 'cadre.nc' })?.id).toBe('f1');
  });

  it('lists every template then every program, each saying which it is', () => {
    const data = defaultData();
    const project = newProject('Projet A');
    const template = newTemplate('Gabarit A');
    project.templates.push(template);
    data.projects.push(project);
    const programs = [{ id: 'f1', name: 'cadre.nc', lineCount: 120, seconds: 0, dangers: 0, noCode: false }];
    const list = actionChoices({ kind: 'pickAny' }, { data, programs })!;
    const kinds = list.items.map((c) => c.sub.split(' · ')[0]);
    expect(kinds.at(-1)).toBe('Programme');
    expect(kinds.slice(0, -1).every((k) => k === 'Modèle')).toBe(true);
    expect(list.items[0]!.label).toBe('Gabarit A');
    expect(list.items[0]!.action).toEqual({ kind: 'runTemplate', projectId: project.id, templateId: template.id });
    expect(list.items.at(-1)!.action).toEqual({ kind: 'runProgram', fileId: 'f1', name: 'cadre.nc' });
    expect(actionChoices({ kind: 'pickAny' }, { data: { ...defaultData(), projects: [], library: [], pointings: [] }, programs: [] })!.items).toEqual([]);
  });

  it('has a conflict-free default keymap', () => {
    const km = defaultKeymap();
    expect(keymapConflicts(km)).toEqual([]);
    expect(km.find((b) => b.code === 'Home')).toMatchObject({ action: { kind: 'home' }, confirm: true, label: 'Origine' });
    expect(km.find((b) => b.code === 'Escape')).toMatchObject({ action: { kind: 'stop' }, confirm: false });
  });

  it('matches modifiers exactly', () => {
    const km = defaultKeymap();
    const shifted: KeyBinding = { ...km[0]!, id: 's', shift: true, action: { kind: 'jog', axis: 'x', dir: -1 } };
    km.push(shifted);
    expect(matchBinding(km, ev('ArrowLeft'))?.id).toBe(km[0]!.id);
    expect(matchBinding(km, ev('ArrowLeft', { shiftKey: true }))?.id).toBe('s');
    expect(matchBinding(km, ev('ArrowLeft', { ctrlKey: true }))).toBeUndefined();
    expect(matchBinding(km, ev('KeyQ'))).toBeUndefined();
  });

  it('finds conflicts', () => {
    const km = defaultKeymap();
    const dup = { ...km[3]!, id: 'dup' };
    const other = { ...km[3]!, id: 'other', alt: true };
    expect(keymapConflicts([...km, dup, other])).toEqual([[km[3]!.id, 'dup']]);
  });

  it('labels combos', () => {
    expect(comboLabel({ label: 'F5', ctrl: true, shift: true, alt: false, meta: false })).toBe('Ctrl+Maj+F5');
    expect(comboLabel({ label: '←', ctrl: false, shift: false, alt: false, meta: false })).toBe('←');
  });

  it('describes actions', () => {
    const data = defaultData();
    const p = newProject('Projet A');
    const t = newTemplate('Pointage');
    p.templates.push(t);
    data.projects.push(p);
    expect(describeAction({ kind: 'jog', axis: 'x', dir: 1 }, data, 10)).toBe('X+ 10 mm');
    expect(describeAction({ kind: 'step', dir: 1 }, data)).toBe('Pas de jog suivant');
    expect(describeAction({ kind: 'home' }, data)).toBe('Origine machine ($H)');
    expect(describeAction({ kind: 'runTemplate', projectId: p.id, templateId: t.id }, data)).toBe('Lancer « Pointage » — Projet A');
    expect(describeAction({ kind: 'runTemplate', projectId: p.id, templateId: 'nope' }, data)).toBe('Modèle introuvable');
    const lib = data.library[0]!;
    expect(describeAction({ kind: 'runTemplate', projectId: null, templateId: lib.id }, data)).toBe('Lancer « Pointage coins 5×3 » — Bibliothèque');
    expect(describeAction({ kind: 'runTemplate', projectId: null, templateId: t.id }, data)).toBe('Modèle introuvable');
  });

  it('finds templates in the library or a project', () => {
    const data = defaultData();
    const p = newProject('P');
    const t = newTemplate('T');
    p.templates.push(t);
    data.projects.push(p);
    const lib = data.library[0]!;
    expect(findTemplate(data, null, lib.id)).toEqual({ template: lib, project: null });
    expect(findTemplate(data, p.id, t.id)).toEqual({ template: t, project: p });
    expect(findTemplate(data, p.id, lib.id)).toBeUndefined();
    expect(findTemplate(data, 'nope', t.id)).toBeUndefined();
  });

  it('builds bindings from events', () => {
    expect(bindingFromEvent({ ...ev('ShiftLeft', { shiftKey: true }), key: 'Shift' })).toBeNull();
    expect(bindingFromEvent({ ...ev('KeyQ', { ctrlKey: true }), key: 'a' })).toEqual({ code: 'KeyQ', label: 'A', ctrl: true, shift: false, alt: false, meta: false });
    expect(bindingFromEvent({ ...ev('Space'), key: ' ' })?.label).toBe('Espace');
    expect(bindingFromEvent({ ...ev('ArrowUp'), key: 'ArrowUp' })?.label).toBe('↑');
    expect(bindingFromEvent({ ...ev('F5'), key: 'F5' })?.label).toBe('F5');
  });
});

describe('swapKeys', () => {
  it('swaps bindings and per-key prefs of two keys', () => {
    const data = defaultData();
    data.prefs.keyColors = { ArrowLeft: '#ff0000' };
    data.prefs.keyLabels = { KeyQ: { text: 'Q!' } };
    const out = swapKeys(data, { code: 'ArrowLeft', label: '←' }, { code: 'KeyQ', label: 'Q' });
    expect(out.settings.keymap.find((b) => b.code === 'KeyQ')).toMatchObject({ label: 'Q', action: { kind: 'jog', axis: 'x', dir: -1 } });
    expect(out.settings.keymap.some((b) => b.code === 'ArrowLeft')).toBe(false);
    expect(out.prefs.keyColors).toEqual({ KeyQ: '#ff0000' });
    expect(out.prefs.keyLabels).toEqual({ ArrowLeft: { text: 'Q!' } });
    expect(out.settings.keymap).toHaveLength(data.settings.keymap.length);
  });
});

describe('shortActionLabel', () => {
  it('gives sticker-sized labels', () => {
    const data = defaultData();
    const t = data.library[0]!;
    expect(shortActionLabel({ kind: 'jog', axis: 'x', dir: -1 }, data)).toBe('X−');
    expect(shortActionLabel({ kind: 'stop' }, data)).toBe('STOP');
    expect(shortActionLabel({ kind: 'zero', axes: ['x', 'y'] }, data)).toBe('0 XY');
    expect(shortActionLabel({ kind: 'runTemplate', projectId: null, templateId: t.id }, data).length).toBeLessThanOrEqual(10);
  });
});

describe('key colours', () => {
  const z = { kind: 'jog', axis: 'z', dir: 1 } as const;
  it('resolves custom › chosen swatch › auto swatch', () => {
    const p = defaultData().prefs;
    expect(keyFill(p, 'PageUp', z)).toMatchObject({ color: '#b49cf0', source: { kind: 'swatch', auto: true } });
    expect(autoSwatchId({ kind: 'stop' })).toBe('safety');
    const chosen = { ...p, keySwatch: { PageUp: 'safety' } };
    expect(keyFill(chosen, 'PageUp', z)).toMatchObject({ color: '#f08a8d', source: { kind: 'swatch', auto: false } });
    expect(keyFill({ ...chosen, keyColors: { PageUp: '#000000' } }, 'PageUp', z)).toMatchObject({ color: '#000000', source: { kind: 'custom' } });
    expect(keyFill({ ...p, palette: [] }, 'PageUp', z).color).toBeUndefined();
  });

  it('normalizes the palette and drops swatch links to missing swatches', () => {
    const d = normalizeData({ version: 1, prefs: { palette: [{ id: 'z', name: ' Z ', color: '#ABCDEF' }, { id: 'z', color: '#000000' }, { id: 'bad', color: 'red' }], keySwatch: { PageUp: 'z', KeyP: 'gone' } } });
    expect(d.prefs.palette).toEqual([{ id: 'z', name: 'Z', color: '#abcdef' }]);
    expect(d.prefs.keySwatch).toEqual({ PageUp: 'z' });
  });
});

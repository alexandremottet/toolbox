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
    expect(KEY_ACTIONS.map((a) => a.kind)).toEqual(['jog', 'step', 'jogMode', 'home', 'unlock', 'probe', 'holdResume', 'stop', 'zero', 'runTemplate', 'pickTemplate', 'stepProject', 'gridOrigin']);
    expect(KEY_ACTIONS.filter((a) => !a.confirmAllowed).map((a) => a.kind)).toEqual(['jogMode', 'holdResume', 'stop', 'pickTemplate', 'stepProject', 'gridOrigin']);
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

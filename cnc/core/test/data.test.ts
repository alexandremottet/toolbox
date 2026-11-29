import { describe, expect, it } from 'vitest';
import { cloneTemplate, defaultData, defaultNodeData, newProject, newTemplate, normalizeData, defaultPalette, exportProjectFile, parseProjectFile, importProject } from '../src/index';

describe('data', () => {
  it('round-trips default data', () => {
    const d = defaultData();
    expect(normalizeData(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(d.library[0]!.graph.nodes.map((n) => n.type)).toEqual(['start', 'spindle', 'holeGrid', 'drill', 'spindle']);
  });

  it('rejects non version-1 data', () => {
    expect(() => normalizeData(null)).toThrow(/objet attendu/);
    expect(() => normalizeData([])).toThrow(/objet attendu/);
    expect(() => normalizeData({ version: 2 })).toThrow(/version/);
  });

  it('fills defaults and drops malformed entries', () => {
    const d = normalizeData({
      version: 1,
      settings: { safeZ: '8', grid: { pitchX: 'x', signX: 1 }, fixtures: [{ name: 'sans id' }] },
      library: [
        { name: 'no id' },
        {
          id: 't',
          graph: {
            nodes: [
              { id: 'a', type: 'start', data: { safeZ: Infinity, extra: 1 } },
              { id: 'b', type: 'drill', position: { x: 1, y: 2 }, data: { depth: 3 } },
              { id: 'c', type: 'laser' },
              { type: 'pause' },
              { id: 'm', type: 'move', data: { x: null, y: '4' } },
            ],
            edges: [{ id: 'e', source: 'a', target: 'b' }, { id: 'f', source: 'a', target: 'c' }, { source: 'a', target: 'b' }],
          },
        },
      ],
    });
    expect(d.settings.safeZ).toBe(8);
    expect(d.settings.grid).toMatchObject({ reference: 'home', pitchX: 50, signX: 1, signY: 1 });
    expect(d.settings.fixtures).toEqual([]);
    expect(d.settings.probe.plateThickness).toBe(20);
    expect(d.projects).toEqual([]);
    const g = d.library[0]!.graph;
    expect(d.library).toHaveLength(1);
    expect(g.nodes.map((n) => n.id)).toEqual(['a', 'b', 'm']);
    expect(g.nodes[0]!.data).toEqual({ safeZ: 5, comment: '' });
    expect(g.nodes[1]).toEqual({ id: 'b', type: 'drill', position: { x: 1, y: 2 }, data: { ...defaultNodeData('drill'), depth: 3 } });
    expect(g.nodes[2]!.data).toEqual({ x: null, y: 4, z: null });
    expect(g.edges).toEqual([{ id: 'e', source: 'a', target: 'b' }]);
  });

  it('clones templates with fresh ids', () => {
    const t = defaultData().library[0]!;
    const c = cloneTemplate(t, 'Copie');
    expect(c.name).toBe('Copie');
    expect(c.id).not.toBe(t.id);
    const oldIds = new Set([...t.graph.nodes.map((n) => n.id), ...t.graph.edges.map((e) => e.id)]);
    expect([...c.graph.nodes.map((n) => n.id), ...c.graph.edges.map((e) => e.id)].some((i) => oldIds.has(i))).toBe(false);
    const ids = new Set(c.graph.nodes.map((n) => n.id));
    expect(c.graph.edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
    expect(c.graph.edges).toHaveLength(t.graph.edges.length);
    expect(c.graph.nodes.map((n) => n.data)).toEqual(t.graph.nodes.map((n) => n.data));
    c.graph.nodes[0]!.position.x = 999;
    expect(t.graph.nodes[0]!.position.x).toBe(0);
  });

  it('creates templates and projects', () => {
    expect(newTemplate('A').graph.nodes.map((n) => n.type)).toEqual(['start']);
    expect(newProject('P')).toMatchObject({ name: 'P', notes: '', templates: [] });
  });
});

describe('data keymap / prefs', () => {
  it('loads old data with default keymap and prefs', () => {
    const d = normalizeData({ version: 1, settings: { safeZ: 5 } });
    expect(d.prefs).toEqual({ highlight: '#e8890c', keyColors: {}, palette: defaultPalette(), keySwatch: {}, sticker: { w: 10, h: 10 }, keyDisplay: 'both', keyLabels: {} });
    expect(d.settings.keymap.length).toBeGreaterThan(5);
    expect(d.settings.keymap.some((b) => b.action.kind === 'stop')).toBe(true);
  });

  it('validates bindings and prefs', () => {
    const base = { code: 'KeyA', label: 'A', ctrl: false, shift: false, alt: false, meta: false };
    const d = normalizeData({
      version: 1,
      prefs: { highlight: 'red', keyColors: { KeyP: '#FF0000', 'bad code': '#000000', KeyQ: 'blue' }, sticker: { w: 2, h: 18 }, keyDisplay: 'icon', keyLabels: { KeyP: { text: '  Pointer  ', display: 'text' }, KeyO: { text: '', display: 'nope' }, 'x y': { text: 'a' }, KeyL: { text: 'A very long custom label' } } },
      settings: {
        jog: { continuous: false },
        keymap: [
          { ...base, id: 's', action: { kind: 'stop' }, confirm: true },
          { ...base, id: 'h', action: { kind: 'holdResume' }, confirm: true },
          { ...base, id: 'j', action: { kind: 'jog', axis: 'w', dir: 1 } },
          { ...base, id: 'k', action: { kind: 'laser' } },
          { ...base, id: 'c', code: 5, action: { kind: 'home' } },
          { ...base, id: 'z', action: { kind: 'zero', axes: ['z', 'x', 'q'] } },
          { ...base, id: 'u', action: { kind: 'unlock' } },
          { ...base, id: 'r', action: { kind: 'runTemplate', projectId: 'p' } },
        ],
      },
    });
    expect(d.prefs.highlight).toBe('#e8890c');
    expect(d.prefs.keyColors).toEqual({ KeyP: '#ff0000' });
    expect(d.prefs.sticker).toEqual({ w: 10, h: 18 });
    expect(d.prefs.keyDisplay).toBe('icon');
    expect(d.prefs.keyLabels).toEqual({ KeyP: { text: 'Pointer', display: 'text' }, KeyL: { text: 'A very long cust' } });
    expect(d.settings.keymap.map((b) => b.id)).toEqual(['s', 'h', 'z', 'u']);
    expect(d.settings.keymap[0]!.confirm).toBe(false);
    expect(d.settings.keymap[1]!.confirm).toBe(false);
    expect(d.settings.keymap[2]!.action).toEqual({ kind: 'zero', axes: ['x', 'z'] });
    expect(d.settings.keymap[3]!.confirm).toBe(true);
    expect(normalizeData({ version: 1, prefs: { highlight: '#00AA11' } }).prefs.highlight).toBe('#00aa11');
  });
});

describe('data jog mode', () => {
  it('adds the jog mode key to keymaps saved before it, once', () => {
    const old = normalizeData({ version: 1, settings: { keymap: [{ id: 'a', code: 'KeyH', label: 'H', action: { kind: 'home' } }] } });
    expect(old.settings.jog.continuous).toBe(false);
    expect(old.settings.keymap.map((b) => [b.code, b.action.kind])).toEqual([['KeyH', 'home'], ['NumLock', 'jogMode']]);
    const removed = normalizeData({ version: 1, settings: { jog: { continuous: true }, keymap: [{ id: 'a', code: 'KeyH', label: 'H', action: { kind: 'home' } }] } });
    expect(removed.settings.jog.continuous).toBe(true);
    expect(removed.settings.keymap).toHaveLength(1);
  });
});

describe('data params / formulas', () => {
  const lib = (t: Record<string, unknown>) => normalizeData({ version: 1, library: [{ id: 't', ...t }] }).library[0]!;

  it('defaults params for old templates and deep-copies them on clone', () => {
    expect(lib({}).params).toEqual([]);
    expect(newTemplate('A').params).toEqual([]);
    const t = defaultData().library[0]!;
    expect(t.params.map((p) => p.key)).toEqual(['dx', 'dy']);
    const c = cloneTemplate(t);
    expect(c.params).toEqual(t.params);
    c.params[0]!.default = 7;
    expect(t.params[0]!.default).toBe(0);
  });

  it('keeps formulas and coerces numeric strings', () => {
    const t = lib({
      graph: {
        nodes: [
          { id: 'g', type: 'holeGrid', data: { x0: ' dx*pitchX ', y0: '2,5', countX: '3', countY: '', pitchX: 'x'.repeat(201), pitchY: Infinity } },
          { id: 'm', type: 'move', data: { x: 'a', y: ' ', z: null } },
          { id: 'p', type: 'points', data: { points: [{ x: 'a', y: '1' }, { x: '', y: 1 }] } },
        ],
      },
    });
    const [g, m, p] = t.graph.nodes;
    expect(g!.data).toEqual({ ...defaultNodeData('holeGrid'), x0: 'dx*pitchX', y0: 2.5, countX: 3 });
    expect(m!.data).toEqual({ x: 'a', y: null, z: null });
    expect(p!.data).toEqual({ points: [{ x: 'a', y: 1 }] });
  });

  it('drops invalid params', () => {
    const t = lib({
      params: [
        { key: 'dx', label: 'X', default: 1, min: 0, max: 5 },
        { key: 'dx', label: 'dup', default: 0 },
        { key: 'min', default: 0 },
        { key: 'pitchX', default: 0 },
        { key: '2a', default: 0 },
        { key: 'a', default: 'x' },
        { key: 'b', default: 0, min: 3, max: 1 },
        { key: 'c', default: 0, min: 'z' },
        { key: 'd', default: '2' },
        'junk',
      ],
    });
    expect(t.params).toEqual([
      { key: 'dx', label: 'X', default: 1, min: 0, max: 5 },
      { key: 'd', label: 'd', default: 2 },
    ]);
  });

  it('accepts runTemplate bindings on the library', () => {
    const base = { code: 'KeyP', label: 'P', ctrl: false, shift: false, alt: false, meta: false };
    const d = normalizeData({
      version: 1,
      settings: {
        jog: { continuous: false },
        keymap: [
          { ...base, id: 'l', action: { kind: 'runTemplate', projectId: null, templateId: 't' } },
          { ...base, id: 'p', action: { kind: 'runTemplate', projectId: 'p', templateId: 't' } },
          { ...base, id: 'u', action: { kind: 'runTemplate', templateId: 't' } },
        ],
      },
    });
    expect(d.settings.keymap.map((b) => b.action)).toEqual([
      { kind: 'runTemplate', projectId: null, templateId: 't' },
      { kind: 'runTemplate', projectId: 'p', templateId: 't' },
    ]);
  });
});

describe('project file', () => {
  const sample = () => {
    const p = newProject('Atelier');
    p.templates.push(newTemplate('T'));
    return p;
  };

  it('round-trips a project', () => {
    const p = sample();
    expect(parseProjectFile(exportProjectFile(p))).toEqual(p);
  });

  it('rejects bad JSON, wrong kind, wrong version, missing project', () => {
    expect(() => parseProjectFile('{nope')).toThrow(/JSON/);
    expect(() => parseProjectFile('[]')).toThrow(/projet CNC/);
    expect(() => parseProjectFile(JSON.stringify({ kind: 'other', version: 1, project: sample() }))).toThrow(/projet CNC/);
    expect(() => parseProjectFile(JSON.stringify({ kind: 'cnc-project', version: 2, project: sample() }))).toThrow(/version/);
    expect(() => parseProjectFile(JSON.stringify({ kind: 'cnc-project', version: 1, project: { name: 'sans id' } }))).toThrow(/identifiant/);
  });

  it('normalizes garbage templates like normalizeData', () => {
    const raw = {
      kind: 'cnc-project',
      version: 1,
      project: {
        id: 'p',
        name: 42,
        createdAt: 1,
        updatedAt: 2,
        templates: [null, 'x', { name: 'no id' }, { id: 't', name: 7, updatedAt: 3, graph: { nodes: [{ id: 'a', type: 'evil', data: {} }, 5], edges: 'x' }, params: [{ key: '__proto__' }, 3] }],
      },
    };
    const p = parseProjectFile(JSON.stringify(raw));
    expect(p.name).toBe('Sans nom');
    expect(p.templates).toHaveLength(1);
    const viaData = normalizeData({ version: 1, projects: [raw.project] }).projects[0];
    expect(p).toEqual(viaData);
    expect(p.templates[0]!.graph.nodes.some((n) => (n.type as string) === 'evil')).toBe(false);
  });

  it('replaces by id, else appends', () => {
    const base = defaultData();
    const a = sample();
    const added = importProject(base, a);
    expect(added.projects).toEqual([a]);
    const other = { ...newProject('B') };
    const two = importProject(added, other);
    const replaced = importProject(two, { ...a, name: 'Renommé' });
    expect(replaced.projects.map((p) => p.name)).toEqual(['Renommé', 'B']);
    expect(replaced.library).toBe(base.library);
  });
});

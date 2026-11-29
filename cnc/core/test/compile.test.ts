import { describe, expect, it } from 'vitest';
import { compile, compileSteps, createNode, stepGcode, defaultData, defaultSettings, exampleCornerSpotGraph, formatNumber } from '../src/index';
import type { GraphNode, TemplateGraph } from '../src/index';

const chain = (...nodes: GraphNode[]): TemplateGraph => ({
  nodes,
  edges: nodes.slice(1).map((n, k) => ({ id: `e${k}`, source: nodes[k]!.id, target: n.id })),
});
const at = { x: 0, y: 0 };

describe('compile', () => {
  it('compiles the corner spot example', () => {
    const r = compile(exampleCornerSpotGraph(), defaultSettings());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.gcode).toMatchInlineSnapshot(`
      "(Pointage coins 5x3)
      G21
      G90
      G17
      G94
      G54
      G0 Z5
      M3 S10000
      G4 P2
      (Pointage)
      G0 X0 Y0
      G0 Z2
      G1 Z-1 F100
      G0 Z2
      G0 Z5
      G0 X200 Y0
      G0 Z2
      G1 Z-1 F100
      G0 Z2
      G0 Z5
      G0 X200 Y100
      G0 Z2
      G1 Z-1 F100
      G0 Z2
      G0 Z5
      G0 X0 Y100
      G0 Z2
      G1 Z-1 F100
      G0 Z2
      G0 Z5
      M5
      G0 Z5
      M5
      M30
      "
    `);
  });

  it('stops the spindle at a pause and warns when drilling without restart', () => {
    const g = chain(
      createNode('start', at),
      createNode('spindle', at),
      createNode('pause', at, { message: 'Changer foret' }),
      createNode('points', at, { points: [{ x: 1, y: 1 }] }),
      createNode('drill', at),
    );
    const r = compile(g, defaultSettings());
    expect(r.gcode).toContain('M5\n(MSG, Changer foret)\nM0');
    expect(r.warnings.some((w) => w.message.includes('Broche'))).toBe(true);
  });

  it('expands pecks manually with dwell', () => {
    const g = chain(
      createNode('start', at),
      createNode('spindle', at),
      createNode('points', at, { points: [{ x: 10, y: -5 }] }),
      createNode('drill', at, { label: '', depth: 2.5, peck: 1, retract: 2, feed: 80, dwell: 0.5 }),
    );
    const r = compile(g, defaultSettings());
    const body = r.gcode.split('\n');
    const from = body.indexOf('G0 X10 Y-5');
    expect(body.slice(from - 2, from + 13)).toEqual([
      'M3 S10000',
      'G4 P2',
      'G0 X10 Y-5',
      'G0 Z2',
      'G1 Z-1 F80',
      'G0 Z2',
      'G0 Z-0.5',
      'G1 Z-2 F80',
      'G0 Z2',
      'G0 Z-1.5',
      'G1 Z-2.5 F80',
      'G4 P0.5',
      'G0 Z2',
      'G0 Z5',
      'G0 Z5',
    ]);
    expect(r.holes).toEqual([{ x: 10, y: -5 }]);
    expect(r.moves.every((m) => m.kind === 'feed' || m.from.z === m.to.z || m.from.x === m.to.x)).toBe(true);
    expect(r.moves.filter((m) => m.from.x !== m.to.x || m.from.y !== m.to.y).every((m) => m.from.z === 5)).toBe(true);
  });

  it('reports structural errors and returns no gcode', () => {
    expect(compile({ nodes: [createNode('spindle', at)], edges: [] }, defaultSettings()).errors).toEqual([
      { message: 'Aucun bloc Départ.' },
    ]);
    const s = createNode('start', at);
    const a = createNode('spindle', at);
    const b = createNode('pause', at);
    const cyc = compile(
      { nodes: [s, a, b], edges: [{ id: '1', source: s.id, target: a.id }, { id: '2', source: a.id, target: b.id }, { id: '3', source: b.id, target: a.id }] },
      defaultSettings(),
    );
    expect(cyc.errors.map((e) => e.nodeId)).toEqual([a.id]);
    expect(cyc.gcode).toBe('');
    const fork = compile(
      { nodes: [s, a, b], edges: [{ id: '1', source: s.id, target: a.id }, { id: '2', source: s.id, target: b.id }] },
      defaultSettings(),
    );
    expect(fork.errors.map((e) => e.nodeId)).toEqual([s.id]);
    const d = createNode('drill', at);
    const noPts = compile(chain(createNode('start', at), d), defaultSettings());
    expect(noPts.errors).toEqual([{ nodeId: d.id, message: 'Aucun point actif avant ce perçage.' }]);
    expect(noPts.gcode).toBe('');
    const two = compile({ nodes: [s, createNode('start', at)], edges: [] }, defaultSettings());
    expect(two.errors).toHaveLength(1);
  });

  it('warns on missing spindle, unreachable nodes and high retract', () => {
    const lone = createNode('pause', at);
    const g = chain(createNode('start', at), createNode('holeGrid', at, { countX: 1, countY: 1 }), createNode('drill', at, { retract: 9 }));
    g.nodes.push(lone);
    const r = compile(g, defaultSettings());
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => w.message)).toEqual([
      'Bloc non relié au Départ : ignoré.',
      'Broche non démarrée avant ce perçage.',
      'Dégagement au-dessus du Z de sécurité.',
    ]);
    expect(r.holes).toEqual([{ x: 0, y: 0 }]);
  });

  it('orders grid holes in serpentine and selects perimeter', () => {
    const g = chain(
      createNode('start', at),
      createNode('spindle', at),
      createNode('holeGrid', at, { countX: 3, countY: 3, pitchX: 10, pitchY: 10, selection: 'perimeter' }),
      createNode('drill', at),
    );
    expect(compile(g, defaultSettings()).holes.map((p) => [p.x, p.y])).toEqual([
      [0, 0], [10, 0], [20, 0], [20, 10], [0, 10], [0, 20], [10, 20], [20, 20],
    ]);
  });

  it('emits probe, move and pause blocks', () => {
    const g = chain(
      createNode('start', at, { comment: 'Équerre (test)!' }),
      createNode('move', at, { x: 5, y: null, z: 1 }),
      createNode('probeZ', at),
      createNode('pause', at, { message: 'Changer outil' }),
    );
    expect(compile(g, defaultSettings()).gcode).toMatchInlineSnapshot(`
      "(Equerre test)
      G21
      G90
      G17
      G94
      G54
      G0 Z5
      G0 X5
      G0 Z1
      M5
      (MSG, Palpage Z : poser la plaque sous l outil)
      M0
      G91
      G38.2 Z-30 F100
      G0 Z2
      G38.2 Z-3 F25
      G90
      G10 L20 P1 Z20
      G0 Z25
      (MSG, Z0 fait : retirer la plaque)
      M0
      M5
      (MSG, Changer outil)
      M0
      G0 Z5
      M5
      M30
      "
    `);
  });

  it('emits home and fixture blocks', () => {
    const settings = { ...defaultSettings(), fixtures: [{ id: 'f', number: 2, name: 'Equerre A', dx: 12.5, dy: -3 }] };
    const g = chain(createNode('start', at), createNode('homeMachine', at), createNode('fixture', at, { fixture: 2 }));
    const r = compile(g, settings);
    expect(r.gcode).toContain('G0 Z5\nM5\n$H\n(Origine Equerre A)\nG0 X12.5 Y-3\nG10 L20 P1 X0 Y0\n');
    expect(compile(chain(createNode('start', at), createNode('fixture', at, { fixture: 3 })), settings).errors[0]?.message).toContain('n°3 introuvable');
    const here = compile(chain(createNode('start', at), createNode('fixture', at, { fixture: 0 })), settings).gcode;
    expect(here).toContain('G0 Z5\n(Origine XY ici)\nG10 L20 P1 X0 Y0\n');
    const own = { ...settings, fixtures: [{ ...settings.fixtures[0]!, zero: { x: 1, y: 2 } }] };
    expect(compile(chain(createNode('start', at), createNode('fixture', at, { fixture: 2, useZero: true })), own).gcode).toContain('G0 X13.5 Y-1\nG10 L20 P1 X0 Y0');
    const noZero = compile(chain(createNode('start', at), createNode('fixture', at, { fixture: 2, useZero: true })), settings);
    expect(noZero.gcode).toContain('G0 X12.5 Y-3');
    expect(noZero.warnings[0]?.message).toContain('pas de 0 propre');
  });

  it('formats numbers', () => {
    expect([1.23456, 2.5, -0.0001, 10, -3.1].map(formatNumber)).toEqual(['1.235', '2.5', '0', '10', '-3.1']);
  });
});

describe('node attribution', () => {
  it('tags lines, moves and points with their block', () => {
    const g = exampleCornerSpotGraph();
    const r = compile(g, defaultSettings());
    const grid = g.nodes.find((n) => n.type === 'holeGrid')!;
    const drill = g.nodes.find((n) => n.type === 'drill')!;
    expect(r.lineNodes).toHaveLength(r.gcode.trimEnd().split('\n').length);
    expect(r.nodePoints[grid.id]).toHaveLength(4);
    expect(r.nodePoints[drill.id]).toEqual(r.nodePoints[grid.id]);
    expect(r.moves.filter((m) => m.nodeId === drill.id && m.kind === 'feed')).toHaveLength(4);
    const lines = r.gcode.split('\n');
    expect(lines.filter((_, k) => r.lineNodes[k] === drill.id && lines[k]!.startsWith('G1'))).toHaveLength(4);
    expect(r.lineNodes[0]).toBe(g.nodes.find((n) => n.type === 'start')!.id);
    expect(r.lineNodes.at(-1)).toBeUndefined();
  });
});

describe('compile with params', () => {
  const grid = (data: Record<string, unknown>) => createNode('holeGrid', at, { countX: 2, countY: 1, pitchX: 10, pitchY: 10, selection: 'all', ...data } as never);

  it('shifts the grid by dx holes', () => {
    const params = [{ key: 'dx', label: 'Décalage X', default: 0 }];
    const g = chain(createNode('start', at), createNode('spindle', at), grid({ x0: 'dx*pitchX', y0: '1,5' }), createNode('drill', at));
    expect(compile(g, defaultSettings(), { params }).holes).toEqual([{ x: 0, y: 1.5 }, { x: 10, y: 1.5 }]);
    expect(compile(g, defaultSettings(), { params, values: { dx: 3 } }).holes).toEqual([{ x: 150, y: 1.5 }, { x: 160, y: 1.5 }]);
  });

  it('reports unknown variables with node id and field label', () => {
    const d = createNode('drill', at, { depth: 'dx + 1' } as never);
    const p = createNode('points', at, { points: [{ x: 'q', y: 1 }] } as never);
    const r = compile(chain(createNode('start', at), p, d), defaultSettings());
    expect(r.errors).toEqual([
      { nodeId: p.id, message: 'Points : variable inconnue « q »' },
      { nodeId: d.id, message: 'Profondeur : variable inconnue « dx »' },
    ]);
    expect(r.gcode).toBe('');
  });

  it('requires integer counts ≥ 1', () => {
    const params = [{ key: 'n', label: 'N', default: 2.5 }];
    const bad = grid({ countX: 'n', countY: 'n - 3' });
    const r = compile(chain(createNode('start', at), bad), defaultSettings(), { params });
    expect(r.errors).toEqual([
      { nodeId: bad.id, message: 'Nombre en X : doit être un entier ≥ 1' },
      { nodeId: bad.id, message: 'Nombre en Y : doit être un entier ≥ 1' },
    ]);
    const ok = compile(chain(createNode('start', at), grid({ countX: 'n*2' })), defaultSettings(), { params });
    expect(ok.errors).toEqual([]);
  });

  it('keeps the library example G-code with default params', () => {
    const t = defaultData().library[0]!;
    const r = compile(t.graph, defaultSettings(), { params: t.params });
    expect(r.errors).toEqual([]);
    expect(r.gcode).toBe(compile(exampleCornerSpotGraph(), defaultSettings()).gcode);
    const shifted = compile(t.graph, defaultSettings(), { params: t.params, values: { dx: 1, dy: 2 } });
    expect(shifted.holes[0]).toEqual({ x: 50, y: 100 });
  });
});

describe('gridOrigin node', () => {
  const graph = (data: Record<string, unknown>) => ({
    nodes: [createNode('start', { x: 0, y: 0 }), { ...createNode('gridOrigin', { x: 1, y: 0 }), data: { holeX: 1, holeY: 1, fixture: 0, ...data } } as GraphNode],
    edges: [] as { id: string; source: string; target: string }[],
  });
  const linked = (g: ReturnType<typeof graph>) => ({ ...g, edges: [{ id: 'e', source: g.nodes[0]!.id, target: g.nodes[1]!.id }] });
  const homed = () => ({ ...defaultSettings(), machineHome: { x: -300, y: -200, measured: true } });

  it('sets G54 on the hole plus fixture, then goes to X0 Y0', () => {
    const r = compile(linked(graph({ holeX: 3, holeY: 2, fixture: 6 })), homed());
    expect(r.errors).toEqual([]);
    expect(r.gcode).toContain('G10 L2 P1 X-187.5 Y-137.5\nG0 X0 Y0');
  });

  it('accepts params and rejects an unknown fixture or a fractional hole', () => {
    const p = [{ key: 'hx', label: 'Trou X', default: 2 }];
    expect(compile(linked(graph({ holeX: 'hx' })), homed(), { params: p }).gcode).toContain('G10 L2 P1 X-250 Y-200');
    expect(compile(linked(graph({ fixture: 9 })), homed()).errors[0]?.message).toMatch(/n°9 introuvable/);
    expect(compile(linked(graph({ holeX: 1.5 })), homed()).errors[0]?.message).toMatch(/entier/);
  });

  it('needs a recorded home with the home reference, not with raw MPos', () => {
    expect(compile(linked(graph({})), defaultSettings()).errors[0]?.message).toMatch(/Home machine inconnu/);
    const raw = defaultSettings();
    raw.grid = { ...raw.grid, reference: 'mpos', signX: -1, signY: -1 };
    expect(compile(linked(graph({ holeX: 3, holeY: 2 })), raw).gcode).toContain('G10 L2 P1 X-100 Y-50');
  });
});

describe('compileSteps', () => {
  it('splits the program per block in chain order, plus the footer', () => {
    const graph = exampleCornerSpotGraph();
    const r = compile(graph, defaultSettings());
    const steps = compileSteps(r);
    expect(steps.map((s) => s.nodeId)).toEqual([...graph.nodes.map((n) => n.id), null]);
    expect(steps.flatMap((s) => s.lines).join('\n') + '\n').toBe(r.gcode);
    expect(steps[2]!.lines).toEqual([]);
    expect(stepGcode(steps[1]!)).toBe('M3 S10000\nG4 P2\nG4 P0\n');
    expect(stepGcode(steps[2]!)).toBe('');
  });
});

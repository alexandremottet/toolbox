import { describe, expect, it } from 'vitest';
import { compile, compileSteps, programSections, sectionAt, cleanGcode, createNode, defaultSettings, groupTemplate, includeLines, includedFiles, defaultData } from '../src/index';
import type { GraphNode, TemplateGraph } from '../src/index';

const chain = (...nodes: GraphNode[]): TemplateGraph => ({
  nodes,
  edges: nodes.slice(1).map((n, k) => ({ id: `e${k}`, source: nodes[k]!.id, target: n.id })),
});
const at = { x: 0, y: 0 };
const file = (name: string) => createNode('ncFile', at, { file: name });
const files = {
  'a.nc': { lines: ['G21', 'G0 X1', 'M5'], dangers: 0 },
  'b.nc': { lines: ['G0 X2'], dangers: 0 },
};

describe('Fichier .nc block', () => {
  it('runs the files one after the other inside one program', () => {
    const r = compile(chain(createNode('start', at), file('a.nc'), file('b.nc')), defaultSettings(), { files });
    expect(r.errors).toEqual([]);
    const lines = r.gcode.trim().split('\n');
    expect(lines.indexOf('G0 X1')).toBeLessThan(lines.indexOf('G0 X2'));
    expect(lines.filter((l) => l === 'M30')).toHaveLength(1);
    expect(lines.at(-1)).toBe('M30');
  });

  it('restores absolute millimetres and the safe height after each file', () => {
    const r = compile(chain(createNode('start', at, { safeZ: 7 }), file('b.nc')), defaultSettings(), { files });
    const lines = r.gcode.trim().split('\n');
    expect(lines.slice(lines.indexOf('G0 X2') + 1, lines.indexOf('G0 X2') + 8)).toEqual(['M5', 'G21', 'G90', 'G17', 'G94', 'G54', 'G0 Z7']);
  });

  it('refuses a file that is not on this device, or not chosen', () => {
    const missing = compile(chain(createNode('start', at), file('c.nc')), defaultSettings(), { files });
    expect(missing.gcode).toBe('');
    expect(missing.errors[0]?.message).toMatch(/« c\.nc » introuvable/);
    expect(compile(chain(createNode('start', at), file('')), defaultSettings(), { files }).errors[0]?.message).toBe('Aucun fichier choisi.');
  });

  it('warns about a file imported with danger alerts', () => {
    const r = compile(chain(createNode('start', at), file('a.nc')), defaultSettings(), { files: { 'a.nc': { lines: ['G0 X1'], dangers: 2 } } });
    expect(r.warnings[0]?.message).toMatch(/2 alerte/);
  });

  it('is one step of a step-by-step run', () => {
    const g = chain(createNode('start', at), file('a.nc'));
    const steps = compileSteps(compile(g, defaultSettings(), { files }));
    expect(steps[1]!.lines.slice(0, 4)).toEqual(['(Fichier a.nc)', 'G21', 'G0 X1', 'M5']);
  });
});

describe('programSections', () => {
  const g = chain(createNode('start', at, { comment: 'x' }), file('a.nc'), createNode('pause', at, { message: 'outil' }), file('b.nc'));
  const r = compile(g, defaultSettings(), { files });
  const sections = programSections(r, g)!;

  it('locates each file in the lines as they are streamed', () => {
    const streamed = cleanGcode(r.gcode);
    expect(sections.map((s) => s.name)).toEqual(['a.nc', 'b.nc']);
    expect(streamed.slice(sections[0]!.start, sections[0]!.start + 3)).toEqual(['G21', 'G0 X1', 'M5']);
    expect(streamed[sections[1]!.start]).toBe('G0 X2');
  });

  it('tells which file a line belongs to, the previous one between two files', () => {
    expect(sectionAt(sections, 0)).toBe(0);
    expect(sectionAt(sections, sections[1]!.start - 1)).toBe(0);
    expect(sectionAt(sections, sections[1]!.start)).toBe(1);
  });

  it('is absent for a program without files', () => {
    const plain = chain(createNode('start', at));
    expect(programSections(compile(plain, defaultSettings()), plain)).toBeUndefined();
  });
});

describe('includeLines', () => {
  it('drops comments and the program end of the file', () => {
    expect(includeLines('%\n(op)\nG0 X1 ; go\nM5\nM30\n%\n')).toEqual(['G0 X1', 'M5']);
    expect(includeLines('M5 M2\nM3 S1000\nM20\n')).toEqual(['M5', 'M3 S1000', 'M20']);
  });
});

describe('groupTemplate', () => {
  const t = groupTemplate('Porte', [
    { name: 'a.nc', tools: [{ number: 1, diameter: 6 }] },
    { name: 'b.nc', tools: [{ number: 1, diameter: 6 }] },
    { name: 'c.nc', tools: [{ number: 3, diameter: 3 }] },
  ]);
  const types = () => {
    const next = new Map(t.graph.edges.map((e) => [e.source, e.target]));
    const out: GraphNode[] = [];
    for (let cur: GraphNode | undefined = t.graph.nodes.find((n) => n.type === 'start'); cur; cur = t.graph.nodes.find((n) => n.id === next.get(cur!.id))) out.push(cur);
    return out;
  };

  it('chains the files in the order given', () => {
    expect(types().flatMap((n) => (n.type === 'ncFile' ? [n.data.file] : []))).toEqual(['a.nc', 'b.nc', 'c.nc']);
  });

  it('pauses for a tool change only where the tool differs', () => {
    const seq = types();
    expect(seq.map((n) => n.type)).toEqual(['start', 'ncFile', 'ncFile', 'pause', 'ncFile']);
    expect(seq[3]!.data).toEqual({ message: 'Changer d’outil : T3 Ø3' });
  });

  it('lists the files the templates of the data run', () => {
    const d = defaultData();
    d.library.push(t);
    expect(includedFiles(d)).toEqual(['a.nc', 'b.nc', 'c.nc']);
  });
});

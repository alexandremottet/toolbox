import { compile, defaultSettings, type MachineSettings } from '@toolbox/cnc-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_POINTING_DEPTH, MAX_OVERSHOOT, pointingTemplate } from '../src';

const screws = [
  { x: 0, y: 50 },
  { x: 0, y: 100 },
  { x: 600, y: 50 },
  { x: 600, y: 100 },
];

describe('pointingTemplate', () => {
  const t = pointingTemplate(screws, { thickness: 20 });

  it('block chain and params', () => {
    const seq = t.graph.nodes.map((n) => n.type);
    expect(seq).toEqual(['start', 'gridOrigin', 'spindle', 'points', 'drill', 'spindle', 'pause']);
    expect(t.params.map((p) => p.key)).toEqual(['holeX', 'holeY', 'depth']);
    expect(t.graph.edges).toHaveLength(seq.length - 1);
    const withProbe = pointingTemplate(screws, { thickness: 20, probeZ: true });
    expect(withProbe.graph.nodes[1]!.type).toBe('probeZ');
  });

  it('defaultSettings: gridOrigin fails while the machine home is unknown', () => {
    const r = compile(t.graph, defaultSettings(), { params: t.params });
    expect(r.gcode).toBe('');
    expect(r.errors.map((e) => e.message)).toEqual(['Home machine inconnu : connectez la machine une fois pour le lire.']);
  });

  it('compiles with a machine home: depth from the stock top', () => {
    const s: MachineSettings = { ...defaultSettings(), machineHome: { x: -800, y: -600, measured: false } };
    const r = compile(t.graph, s, { params: t.params });
    expect(r.errors).toEqual([]);
    expect(r.gcode).toContain('G10 L2 P1 X-800 Y-600');
    expect(r.gcode).toContain(`Z-${DEFAULT_POINTING_DEPTH}`);
    expect(r.gcode).toContain('(MSG, Visser les vis M6)');
    expect(r.holes).toHaveLength(4);
    const thin = compile(t.graph, s, { params: t.params, values: { depth: 3.5, holeX: 2, holeY: 3 } });
    expect(thin.gcode).toContain('Z-3.5');
    expect(thin.gcode).toContain('G10 L2 P1 X-750 Y-500');
  });

  it("grid reference 'mpos' compiles without a home", () => {
    const d = defaultSettings();
    const r = compile(t.graph, { ...d, grid: { ...d.grid, reference: 'mpos' } }, { params: t.params });
    expect(r.errors).toEqual([]);
  });

  it('depth clamped to thickness + 1 mm', () => {
    const deep = pointingTemplate(screws, { thickness: 20, depth: 30 });
    expect(deep.params.find((p) => p.key === 'depth')!.default).toBe(20 + MAX_OVERSHOOT);
    expect((deep.graph.nodes.find((n) => n.type === 'drill')!.data as { depth: string }).depth).toBe('depth');
  });
});

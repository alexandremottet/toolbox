import { join } from 'node:path';
import { checkBoundaries } from '@toolbox/boundaries';
import { describe, expect, it } from 'vitest';

describe('architecture', () => {
  it('keeps modules layered', () => {
    expect(
      checkBoundaries(join(process.cwd(), 'src'), {
        'index.ts': ['geometry', 'dxf', 'layout', 'stock', 'mesh', 'gauge', 'program', 'compare'],
        geometry: [],
        dxf: ['geometry'],
        layout: ['geometry'],
        stock: ['geometry', 'layout'],
        mesh: ['geometry'],
        gauge: ['geometry', 'mesh'],
        program: [],
        compare: ['geometry', 'layout', 'stock'],
      }),
    ).toEqual([]);
  });
});

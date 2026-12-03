import { join } from 'node:path';
import { checkBoundaries } from '@toolbox/boundaries';
import { describe, expect, it } from 'vitest';

describe('architecture', () => {
  it('keeps features independent and layers pointing down', () => {
    const src = join(import.meta.dirname, '../src');
    expect(
      checkBoundaries(src, {
        app: ['features', 'entities', 'shared'],
        features: ['entities', 'shared'],
        entities: ['entities', 'shared'],
        shared: ['shared'],
      }),
    ).toEqual([]);
  });
});

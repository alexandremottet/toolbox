import { join } from 'node:path';
import { checkBoundaries } from '@toolbox/boundaries';
import { describe, expect, it } from 'vitest';

describe('architecture', () => {
  it('keeps features independent and layers pointing down', () => {
    expect(
      checkBoundaries(join(import.meta.dirname, '../src'), {
        app: ['features', 'shared'],
        features: ['shared'],
        shared: ['shared'],
      }),
    ).toEqual([]);
  });
});

import { join } from 'node:path';
import { checkBoundaries } from '@toolbox/boundaries';
import { describe, expect, it } from 'vitest';

describe('architecture', () => {
  it('keeps the editor above ui and the entry above both', () => {
    expect(
      checkBoundaries(join(import.meta.dirname, '../src'), {
        'index.ts': ['editor', 'ui'],
        editor: ['ui'],
        ui: ['ui'],
      }),
    ).toEqual([]);
  });
});

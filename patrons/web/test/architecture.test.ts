import { join } from 'node:path';
import { checkBoundaries } from '@toolbox/boundaries';
import { describe, expect, it } from 'vitest';

describe('architecture', () => {
  it('keeps templates independent of each other and of the app', () => {
    expect(checkBoundaries(join(import.meta.dirname, '../src'), { app: ['templates', 'sheet'], templates: ['sheet'], sheet: ['sheet'] })).toEqual(
      [],
    );
  });
});

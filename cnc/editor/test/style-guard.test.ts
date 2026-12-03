import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const BANNED = /rounded-full|rounded-2xl|rounded-3xl|glass|btn-primary|backdrop-blur|bg-linear|bg-gradient/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|css)$/.test(f) ? [p] : [];
  });
}

describe('style guard', () => {
  it('uses no glass, gradient, pill or large-radius classes', () => {
    const bad = files(join(import.meta.dirname, '../src')).filter((f) => BANNED.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});

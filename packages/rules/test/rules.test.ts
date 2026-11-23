import { describe, expect, it } from 'vitest';
import { firstMatch, pipeline, regexTable, replace } from '../src/index';

describe('rule engine', () => {
  it('returns first matching value or computed value', () => {
    const rules = [
      { when: (n: number) => n < 0, then: 'neg' },
      { when: (n: number) => n > 10, then: (n: number) => `big${n}` },
    ];
    expect(firstMatch(rules, -1)).toBe('neg');
    expect(firstMatch(rules, 11)).toBe('big11');
    expect(firstMatch(rules, 5)).toBeUndefined();
  });
  it('chains string steps and regex tables', () => {
    expect(pipeline([replace(/a/g, 'b'), (s) => s.toUpperCase()], 'aa')).toBe('BB');
    expect(
      firstMatch(
        regexTable(
          (s: string) => s,
          [
            [/^X/, 1],
            [/Y/, 2],
          ],
        ),
        'aYb',
      ),
    ).toBe(2);
  });
});

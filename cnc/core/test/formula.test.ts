import { describe, expect, it } from 'vitest';
import {
  BUILTIN_VARS,
  FormulaError,
  builtinScope,
  defaultSettings,
  evalFormula,
  formulaVars,
  isParamKey,
  paramValues,
  resolveNumeric,
} from '../src/index';

const ev = (s: string, scope: Record<string, number> = {}): number => evalFormula(s, scope);
const err = (s: string, scope: Record<string, number> = {}): string => {
  try {
    evalFormula(s, scope);
  } catch (e) {
    expect(e).toBeInstanceOf(FormulaError);
    return (e as Error).message;
  }
  throw new Error('no error');
};

describe('formula', () => {
  it('respects precedence and parentheses', () => {
    expect(ev('1 + 2 * 3')).toBe(7);
    expect(ev('(1 + 2) * 3')).toBe(9);
    expect(ev('10 - 4 - 3')).toBe(3);
    expect(ev('12 / 3 / 2')).toBe(2);
    expect(ev('7 % 4 + 1')).toBe(4);
  });

  it('handles unary signs and decimals', () => {
    expect(ev('-2 * -3')).toBe(6);
    expect(ev('--2')).toBe(2);
    expect(ev('+-2 + 1')).toBe(-1);
    expect(ev('-(1 + 1)')).toBe(-2);
    expect(ev('1,5 * 2')).toBe(3);
    expect(ev('.5 + 1.25')).toBe(1.75);
  });

  it('uses variables and functions', () => {
    expect(ev('dx*pitchX + 1', { dx: 3, pitchX: 50 })).toBe(151);
    expect(ev('min(3, 1; 2)')).toBe(1);
    expect(ev('max(a, 5)', { a: 9 })).toBe(9);
    expect(ev('round(2.5) + floor(-1.5) + ceil(0.2) + abs(-4)')).toBe(3 - 2 + 1 + 4);
  });

  it('reports errors in French', () => {
    expect(err('x + 1')).toBe('variable inconnue « x »');
    expect(err('1 +')).toBe('erreur de syntaxe à la position 4');
    expect(err('1 $ 2')).toBe('erreur de syntaxe à la position 3');
    expect(err('(1')).toMatch(/syntaxe/);
    expect(err('1 2')).toMatch(/syntaxe/);
    expect(err('1 / 0')).toBe('division par zéro');
    expect(err('1 % (2 - 2)')).toBe('division par zéro');
    expect(err('foo(1)')).toBe('fonction inconnue « foo »');
    expect(err('round(1, 2)')).toMatch(/arguments/);
    expect(err('1'.repeat(201))).toMatch(/trop longue/);
    expect(err('('.repeat(60) + '1' + ')'.repeat(60))).toMatch(/imbriquée/);
    expect(err('-'.repeat(60) + '1')).toMatch(/imbriquée/);
    expect(err('')).toBe('formule vide');
    expect(err('big * big', { big: 1e308 })).toBe('résultat non fini');
  });

  it('has no access to globals or prototypes', () => {
    for (const s of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'Math', 'globalThis']) {
      expect(err(s)).toBe(`variable inconnue « ${s} »`);
    }
    expect(err('constructor(1)')).toMatch(/fonction inconnue/);
    expect(err('this.x')).toMatch(/syntaxe/);
    expect(err('a[0]')).toMatch(/syntaxe/);
  });

  it('lists variables', () => {
    expect(formulaVars('dx*pitchX + max(dy, dx) - 1')).toEqual(['dx', 'pitchX', 'dy']);
    expect(formulaVars('1 +')).toEqual([]);
    expect(formulaVars('3')).toEqual([]);
  });

  it('resolves numerics', () => {
    expect(resolveNumeric(4, {})).toBe(4);
    expect(resolveNumeric(' 2,5 ', {})).toBe(2.5);
    expect(resolveNumeric('-3', {})).toBe(-3);
    expect(resolveNumeric('a + 1', { a: 1 })).toBe(2);
  });

  it('validates param keys', () => {
    expect(isParamKey('dx')).toBe(true);
    expect(isParamKey('_n2')).toBe(true);
    expect(['2a', 'a-b', '', 'min', 'round', ...BUILTIN_VARS, '__proto__'].some(isParamKey)).toBe(false);
  });

  it('builds scopes', () => {
    const s = defaultSettings();
    s.grid.pitchY = 25;
    expect({ ...builtinScope(s) }).toEqual({ pitchX: 50, pitchY: 25, safeZ: 5 });
    const params = [
      { key: 'a', label: 'A', default: 1 },
      { key: 'b', label: 'B', default: 2, min: 0, max: 10 },
    ];
    expect({ ...paramValues(params) }).toEqual({ a: 1, b: 2 });
    expect({ ...paramValues(params, { a: 5, b: 99, c: 1 }) }).toEqual({ a: 5, b: 10 });
    expect({ ...paramValues(params, { a: NaN, b: -1 }) }).toEqual({ a: 1, b: 0 });
  });
});

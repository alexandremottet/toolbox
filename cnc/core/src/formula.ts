// Safe arithmetic formulas for template fields: hand-written parser, no eval.
import type { MachineSettings, Numeric, TemplateParam } from './types';

export class FormulaError extends Error {
  constructor(
    message: string,
    readonly pos?: number,
  ) {
    super(message);
    this.name = 'FormulaError';
  }
}

export const FORMULA_MAX_LENGTH = 200;
const MAX_DEPTH = 32;

export const FORMULA_FUNCTIONS: readonly string[] = ['min', 'max', 'round', 'floor', 'ceil', 'abs'];
export const BUILTIN_VARS: readonly string[] = ['pitchX', 'pitchY', 'safeZ'];

type Tok =
  | { t: 'num'; v: number; pos: number }
  | { t: 'id'; v: string; pos: number }
  | { t: 'op'; v: string; pos: number }
  | { t: 'end'; pos: number };

type Ast =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; e: Ast }
  | { t: 'bin'; op: string; a: Ast; b: Ast }
  | { t: 'call'; fn: string; args: Ast[] };

const syntax = (pos: number): FormulaError => new FormulaError(`erreur de syntaxe à la position ${pos + 1}`, pos);
const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';
const isIdStart = (c: string | undefined): boolean => c !== undefined && /[A-Za-z_]/.test(c);
const isIdChar = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9_]/.test(c);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    const start = i;
    // Decimal comma only directly between digits, else it separates arguments.
    if (isDigit(c) || (c === '.' && isDigit(src[i + 1]))) {
      while (isDigit(src[i])) i++;
      if ((src[i] === '.' || src[i] === ',') && (isDigit(src[i + 1]) || (src[i] === '.' && i > start))) {
        i++;
        while (isDigit(src[i])) i++;
      }
      if (isIdChar(src[i]) || src[i] === '.') throw syntax(i);
      out.push({ t: 'num', v: Number(src.slice(start, i).replace(',', '.')), pos: start });
      continue;
    }
    if (isIdStart(c)) {
      while (isIdChar(src[i])) i++;
      out.push({ t: 'id', v: src.slice(start, i), pos: start });
      continue;
    }
    if ('+-*/%(),;'.includes(c)) {
      out.push({ t: 'op', v: c === ';' ? ',' : c, pos: start });
      i++;
      continue;
    }
    throw syntax(i);
  }
  out.push({ t: 'end', pos: src.length });
  return out;
}

function parse(src: string): Ast {
  if (src.length > FORMULA_MAX_LENGTH) throw new FormulaError(`formule trop longue (${FORMULA_MAX_LENGTH} caractères max)`);
  if (src.trim() === '') throw new FormulaError('formule vide');
  const toks = tokenize(src);
  let k = 0;
  let depth = 0;
  const peek = (): Tok => toks[k]!;
  const isOp = (v: string): boolean => {
    const t = peek();
    return t.t === 'op' && t.v === v;
  };
  const expect = (v: string): void => {
    if (!isOp(v)) throw syntax(peek().pos);
    k++;
  };
  const enter = (): void => {
    if (++depth > MAX_DEPTH) throw new FormulaError('expression trop imbriquée');
  };

  const expr = (): Ast => {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[k++] as { v: string }).v;
      a = { t: 'bin', op, a, b: term() };
    }
    return a;
  };
  const term = (): Ast => {
    let a = unary();
    while (isOp('*') || isOp('/') || isOp('%')) {
      const op = (toks[k++] as { v: string }).v;
      a = { t: 'bin', op, a, b: unary() };
    }
    return a;
  };
  const unary = (): Ast => {
    if (isOp('+') || isOp('-')) {
      const neg = (toks[k++] as { v: string }).v === '-';
      enter();
      const e = unary();
      depth--;
      return neg ? { t: 'neg', e } : e;
    }
    return primary();
  };
  const primary = (): Ast => {
    const t = peek();
    if (t.t === 'num') {
      k++;
      return { t: 'num', v: t.v };
    }
    if (t.t === 'id') {
      k++;
      if (!isOp('(')) return { t: 'var', name: t.v };
      if (!FORMULA_FUNCTIONS.includes(t.v)) throw new FormulaError(`fonction inconnue « ${t.v} »`, t.pos);
      k++;
      enter();
      const args: Ast[] = [];
      if (!isOp(')')) {
        args.push(expr());
        while (isOp(',')) {
          k++;
          args.push(expr());
        }
      }
      expect(')');
      depth--;
      const variadic = t.v === 'min' || t.v === 'max';
      if (variadic ? args.length < 1 : args.length !== 1) throw new FormulaError(`nombre d’arguments invalide pour « ${t.v} »`, t.pos);
      return { t: 'call', fn: t.v, args };
    }
    if (isOp('(')) {
      k++;
      enter();
      const e = expr();
      expect(')');
      depth--;
      return e;
    }
    throw syntax(t.pos);
  };

  const ast = expr();
  if (peek().t !== 'end') throw syntax(peek().pos);
  return ast;
}

function evaluate(n: Ast, scope: Record<string, number>): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var': {
      if (!Object.prototype.hasOwnProperty.call(scope, n.name)) throw new FormulaError(`variable inconnue « ${n.name} »`);
      const v = scope[n.name];
      if (typeof v !== 'number') throw new FormulaError(`variable inconnue « ${n.name} »`);
      return v;
    }
    case 'neg':
      return -evaluate(n.e, scope);
    case 'bin': {
      const a = evaluate(n.a, scope);
      const b = evaluate(n.b, scope);
      switch (n.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        default:
          if (b === 0) throw new FormulaError('division par zéro');
          return n.op === '/' ? a / b : a % b;
      }
    }
    case 'call': {
      const args = n.args.map((x) => evaluate(x, scope));
      const x = args[0]!;
      switch (n.fn) {
        case 'min':
          return Math.min(...args);
        case 'max':
          return Math.max(...args);
        case 'round':
          return Math.round(x);
        case 'floor':
          return Math.floor(x);
        case 'ceil':
          return Math.ceil(x);
        default:
          return Math.abs(x);
      }
    }
  }
}

/** Evaluates `src` against `scope`; throws FormulaError (French message). */
export function evalFormula(src: string, scope: Record<string, number>): number {
  const v = evaluate(parse(src), scope);
  if (!Number.isFinite(v)) throw new FormulaError('résultat non fini');
  return v === 0 ? 0 : v;
}

/** Variables used by `src` (functions excluded), in order; [] on syntax error. */
export function formulaVars(src: string): string[] {
  let ast: Ast;
  try {
    ast = parse(src);
  } catch {
    return [];
  }
  const out: string[] = [];
  const visit = (n: Ast): void => {
    if (n.t === 'var') {
      if (!out.includes(n.name)) out.push(n.name);
    } else if (n.t === 'neg') visit(n.e);
    else if (n.t === 'bin') {
      visit(n.a);
      visit(n.b);
    } else if (n.t === 'call') n.args.forEach(visit);
  };
  visit(ast);
  return out;
}

const PURE_NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/** Finite number when `s` is a plain number literal (decimal comma allowed), else undefined. */
export function parseNumberLiteral(s: string): number | undefined {
  const t = s.trim();
  if (t === '') return undefined;
  const n = PURE_NUMBER.test(t) ? Number(t.replace(',', '.')) : Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Numbers pass through; strings are parsed or evaluated. */
export function resolveNumeric(v: Numeric, scope: Record<string, number>): number {
  if (typeof v === 'number') return v;
  return parseNumberLiteral(v) ?? evalFormula(v.trim(), scope);
}

/** Valid template param key: identifier, not a function nor a builtin. */
export function isParamKey(k: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && !FORMULA_FUNCTIONS.includes(k) && !BUILTIN_VARS.includes(k) && k !== '__proto__';
}

/** Variables always available in formulas. */
export function builtinScope(settings: MachineSettings): Record<string, number> {
  const s: Record<string, number> = Object.create(null);
  s.pitchX = settings.grid.pitchX;
  s.pitchY = settings.grid.pitchY;
  s.safeZ = settings.safeZ;
  return s;
}

/** Param defaults overlaid by finite `values`, clamped to min/max. */
export function paramValues(params: TemplateParam[], values?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = Object.create(null);
  for (const p of params) {
    const given = values && Object.prototype.hasOwnProperty.call(values, p.key) ? values[p.key] : undefined;
    let v = typeof given === 'number' && Number.isFinite(given) ? given : p.default;
    if (p.min !== undefined && v < p.min) v = p.min;
    if (p.max !== undefined && v > p.max) v = p.max;
    out[p.key] = v;
  }
  return out;
}

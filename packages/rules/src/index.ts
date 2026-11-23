/** Declarative rule: first rule whose `when` matches yields `then`. */
export interface Rule<C, V> {
  when: (ctx: C) => boolean;
  then: V | ((ctx: C) => V);
}

export function firstMatch<C, V>(rules: readonly Rule<C, V>[], ctx: C): V | undefined {
  for (const r of rules) if (r.when(ctx)) return typeof r.then === 'function' ? (r.then as (c: C) => V)(ctx) : r.then;
  return undefined;
}

/** Ordered string transforms applied one after another. */
export type Step = (s: string) => string;
export const pipeline = (steps: readonly Step[], input: string) => steps.reduce((acc, step) => step(acc), input);
export const replace =
  (re: RegExp, by = ''): Step =>
  (s) =>
    s.replace(re, by);

/** Rule built from a regex tested against one field of the context. */
export const matches =
  <C>(pick: (c: C) => string, re: RegExp) =>
  (c: C) =>
    re.test(pick(c));

/** Rules from a [regex, value] table tested against one field. */
export const regexTable = <C, V>(pick: (c: C) => string, table: readonly (readonly [RegExp, V])[]): Rule<C, V>[] =>
  table.map(([re, then]) => ({ when: matches(pick, re), then }));

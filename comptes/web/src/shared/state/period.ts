import { firstMatch, type Rule } from '@toolbox/rules';

const iso = (d: Date) => d.toISOString().slice(0, 10);

const lastTwelveMonths = (lastDate: string) => {
  const end = lastDate ? new Date(lastDate) : new Date();
  const start = new Date(end);
  start.setFullYear(start.getFullYear() - 1);
  start.setDate(start.getDate() + 1);
  return { from: iso(start), to: iso(end) };
};

type Range = { from?: string; to?: string };
const monthEnd = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y!, m!, 0)).getUTCDate()).padStart(2, '0')}`;
};

const PERIOD_RULES: Rule<{ period: string; lastDate: string }, Range>[] = [
  { when: (c) => c.period === 'all', then: {} },
  { when: (c) => /^y\d{4}$/.test(c.period), then: (c) => ({ from: `${c.period.slice(1)}-01-01`, to: `${c.period.slice(1)}-12-31` }) },
  { when: (c) => /^m\d{4}-\d{2}$/.test(c.period), then: (c) => ({ from: `${c.period.slice(1)}-01`, to: monthEnd(c.period.slice(1)) }) },
  { when: () => true, then: (c) => lastTwelveMonths(c.lastDate) },
];

/** Date range of a period id: `last12`, `all`, `y<year>` or `m<year>-<month>`. */
export const periodRange = (period: string, lastDate: string): Range => firstMatch(PERIOD_RULES, { period, lastDate })!;

/** Neighbouring month period within `months` (newest first), or undefined at either end. */
export const shiftMonth = (period: string, months: string[], delta: 1 | -1): string | undefined => {
  const i = months.indexOf(period.slice(1));
  const next = i < 0 ? undefined : months[i - delta];
  return next && `m${next}`;
};

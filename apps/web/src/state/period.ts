import { firstMatch, type Rule } from '@comptes/rules';

const iso = (d: Date) => d.toISOString().slice(0, 10);

const lastTwelveMonths = (lastDate: string) => {
  const end = lastDate ? new Date(lastDate) : new Date();
  const start = new Date(end);
  start.setFullYear(start.getFullYear() - 1);
  start.setDate(start.getDate() + 1);
  return { from: iso(start), to: iso(end) };
};

type Range = { from?: string; to?: string };
const PERIOD_RULES: Rule<{ period: string; lastDate: string }, Range>[] = [
  { when: (c) => c.period === 'all', then: {} },
  { when: (c) => /^y\d{4}$/.test(c.period), then: (c) => ({ from: `${c.period.slice(1)}-01-01`, to: `${c.period.slice(1)}-12-31` }) },
  { when: () => true, then: (c) => lastTwelveMonths(c.lastDate) },
];

/** Date range of a period id: `last12`, `all` or `y<year>`. */
export const periodRange = (period: string, lastDate: string): Range => firstMatch(PERIOD_RULES, { period, lastDate })!;

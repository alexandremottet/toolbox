import type { PriceBar } from "@toolbox/b-analysis-core";

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isIsoDate = (s: string): boolean => ISO_DATE.test(s);

const toUtcMs = (d: string): number => {
	const m = ISO_DATE.exec(d);
	if (!m) throw new RangeError(`not an ISO date: ${d}`);
	return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

const fromUtcMs = (ms: number): string =>
	new Date(ms).toISOString().slice(0, 10);

export const addCalendarDays = (d: string, n: number): string =>
	fromUtcMs(toUtcMs(d) + n * DAY_MS);

export const diffCalendarDays = (a: string, b: string): number =>
	Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS);

/** 0 = Sunday … 6 = Saturday */
export const weekday = (d: string): number => new Date(toUtcMs(d)).getUTCDay();

export const isWeekend = (d: string): boolean => {
	const w = weekday(d);
	return w === 0 || w === 6;
};

/** Index of the first element >= x in an ascending array. */
export const lowerBound = (sorted: readonly string[], x: string): number => {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if ((sorted[mid] as string) < x) lo = mid + 1;
		else hi = mid;
	}
	return lo;
};

/** Index of the first element > x in an ascending array. */
export const upperBound = (sorted: readonly string[], x: string): number => {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if ((sorted[mid] as string) <= x) lo = mid + 1;
		else hi = mid;
	}
	return lo;
};

const isStrictlyAscending = (xs: readonly string[]): boolean => {
	for (let i = 1; i < xs.length; i++)
		if ((xs[i - 1] as string) >= (xs[i] as string)) return false;
	return true;
};

export const sortedUnique = (xs: readonly string[]): string[] =>
	isStrictlyAscending(xs) ? [...xs] : [...new Set(xs)].sort();

/** Bars ascending by date, one per date (the last one wins on duplicates). */
export const sortedBars = (prices: readonly PriceBar[]): PriceBar[] => {
	let ok = true;
	for (let i = 1; i < prices.length && ok; i++) {
		if ((prices[i - 1] as PriceBar).date >= (prices[i] as PriceBar).date)
			ok = false;
	}
	if (ok) return [...prices];
	const byDate = new Map<string, PriceBar>();
	for (const p of prices) byDate.set(p.date, p);
	return [...byDate.values()].sort((a, b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
	);
};

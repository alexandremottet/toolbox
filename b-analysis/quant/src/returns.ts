import type { PriceBar } from "@toolbox/b-analysis-core";
import { lowerBound, sortedBars } from "./dates";

const validPrice = (x: number): boolean => Number.isFinite(x) && x > 0;

/** Simple daily returns from adjClose, keyed by the date of the later close. */
export function dailyReturns(prices: readonly PriceBar[]): Map<string, number> {
	const bars = sortedBars(prices);
	const out = new Map<string, number>();
	for (let i = 1; i < bars.length; i++) {
		const prev = (bars[i - 1] as PriceBar).adjClose;
		const cur = bars[i] as PriceBar;
		if (validPrice(prev) && validPrice(cur.adjClose))
			out.set(cur.date, cur.adjClose / prev - 1);
	}
	return out;
}

/**
 * Return over `offsetDays` sessions starting at `from` (the first trading day on/after it):
 * adjClose(from + offsetDays - 1) / adjClose(day before from) - 1. With fewer future sessions
 * than asked, uses the last one available. `offsetDays` <= 0 gives 0.
 */
export function windowReturn(
	prices: readonly PriceBar[],
	from: string,
	offsetDays: number,
): number {
	const bars = sortedBars(prices);
	const dates = bars.map((b) => b.date);
	const i0 = lowerBound(dates, from);
	if (i0 >= bars.length)
		throw new RangeError(`no trading day on or after ${from}`);
	if (i0 === 0) throw new RangeError(`no close before ${from}`);
	if (offsetDays <= 0) return 0;
	const end = Math.min(i0 + offsetDays - 1, bars.length - 1);
	return (
		(bars[end] as PriceBar).adjClose / (bars[i0 - 1] as PriceBar).adjClose - 1
	);
}

/** Inner join of two return series on date, ascending. */
export function alignSeries(
	a: ReadonlyMap<string, number>,
	b: ReadonlyMap<string, number>,
): [string, number, number][] {
	const out: [string, number, number][] = [];
	for (const [date, ra] of a) {
		const rb = b.get(date);
		if (rb !== undefined) out.push([date, ra, rb]);
	}
	return out.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
}

/** Cumulative return since `base` (default: first bar), from adjClose; for comparing listings in different currencies. */
export function normalizeSeries(
	prices: readonly PriceBar[],
	base?: string,
): { date: string; value: number }[] {
	const bars = sortedBars(prices);
	const i0 =
		base === undefined
			? 0
			: lowerBound(
					bars.map((b) => b.date),
					base,
				);
	const ref = bars[i0]?.adjClose;
	if (ref === undefined || !validPrice(ref)) return [];
	return bars
		.slice(i0)
		.map((b) => ({ date: b.date, value: b.adjClose / ref - 1 }));
}

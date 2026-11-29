import type { PriceBar } from "@toolbox/b-analysis-core";
import { sortedBars } from "./dates";
import { sma } from "./stats";

export type RiskLevel = "normal" | "caution" | "high" | "severe";

export interface RegimeDay {
	date: string;
	d5: number;
	d15: number;
	d25: number;
	belowMa50: boolean;
	regime: RiskLevel;
}

export interface RegimeSpanOut {
	from: string;
	to: string;
	regime: RiskLevel;
	d25: number;
}

export const DD_DROP = 0.002;
export const DD_EXPIRY = 25;
export const DD_INVALIDATION = 0.05;

/** IBD distribution day: close down at least 0.2% on higher volume than the previous session. */
export const isDistributionDay = (bar: PriceBar, prev: PriceBar): boolean =>
	prev.adjClose > 0 &&
	bar.adjClose / prev.adjClose - 1 <= -DD_DROP &&
	bar.volume > prev.volume;

export const riskLevel = (
	d5: number,
	d15: number,
	d25: number,
	belowMa50: boolean,
): RiskLevel => {
	if (d25 >= 6 || d15 >= 4 || (belowMa50 && d25 >= 5)) return "severe";
	if (d25 >= 5 || d15 >= 3 || d5 >= 2) return "high";
	if (d25 >= 3) return "caution";
	return "normal";
};

/**
 * Daily IBD-style risk level of an index from its own prices. A distribution day stays active
 * for 25 sessions unless a later close is 5% above its close. Uses only bars up to each day.
 */
export function marketRegime(index: readonly PriceBar[]): RegimeDay[] {
	const bars = sortedBars(index);
	const closes = bars.map((b) => b.adjClose);
	const dds: { i: number; close: number; invalid: boolean }[] = [];
	const out: RegimeDay[] = [];
	for (let i = 1; i < bars.length; i++) {
		const bar = bars[i] as PriceBar;
		for (const d of dds)
			if (!d.invalid && bar.adjClose >= d.close * (1 + DD_INVALIDATION))
				d.invalid = true;
		if (isDistributionDay(bar, bars[i - 1] as PriceBar))
			dds.push({ i, close: bar.adjClose, invalid: false });
		const active = dds.filter((d) => !d.invalid && i - d.i < DD_EXPIRY);
		const count = (n: number) => active.filter((d) => i - d.i < n).length;
		const ma50 = sma(closes, i, 50);
		const belowMa50 = ma50 !== undefined && bar.adjClose < ma50;
		const d5 = count(5);
		const d15 = count(15);
		const d25 = count(25);
		out.push({
			date: bar.date,
			d5,
			d15,
			d25,
			belowMa50,
			regime: riskLevel(d5, d15, d25, belowMa50),
		});
	}
	return out;
}

export function regimeSpans(days: readonly RegimeDay[]): RegimeSpanOut[] {
	const spans: RegimeSpanOut[] = [];
	for (const d of days) {
		const last = spans[spans.length - 1];
		if (last && last.regime === d.regime) {
			last.to = d.date;
			last.d25 = Math.max(last.d25, d.d25);
		} else
			spans.push({ from: d.date, to: d.date, regime: d.regime, d25: d.d25 });
	}
	return spans;
}

/** Regime in force at `date` (the last day on or before it). */
export const regimeAt = (
	days: readonly RegimeDay[],
	date: string,
): RiskLevel | undefined => {
	let lo = 0;
	let hi = days.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if ((days[mid] as RegimeDay).date <= date) lo = mid + 1;
		else hi = mid;
	}
	return lo > 0 ? (days[lo - 1] as RegimeDay).regime : undefined;
};

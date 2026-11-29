import type { PriceBar } from "@toolbox/b-analysis-core";
import { addCalendarDays, weekday } from "@toolbox/b-analysis-quant";
import { gapAt } from "./priceMath";
import { type Draft, type Method, loc, pct, pctFr } from "./types";

export const PEAD_MIN_GAP = 0.03;
export const PEAD_HORIZONS = [5, 20, 60] as const;
export const PEAD_WATCH_WEEKS = 5;

export type PeadStage = "MONITORING" | "SIGNAL_READY" | "BREAKOUT" | "EXPIRED";

interface Week {
	start: string;
	open: number;
	high: number;
	low: number;
	close: number;
}

const mondayOf = (d: string): string =>
	addCalendarDays(d, -((weekday(d) + 6) % 7));

export const weeklyCandles = (bars: readonly PriceBar[]): Week[] => {
	const weeks: Week[] = [];
	for (const b of bars) {
		const start = mondayOf(b.date);
		const w = weeks[weeks.length - 1];
		if (w && w.start === start) {
			w.high = Math.max(w.high, b.high);
			w.low = Math.min(w.low, b.low);
			w.close = b.close;
		} else
			weeks.push({
				start,
				open: b.open,
				high: b.high,
				low: b.low,
				close: b.close,
			});
	}
	return weeks;
};

/**
 * pead-screener's weekly pattern after a gap up (mirrored for a gap down): a red week is the
 * pullback, a later week above its high is the breakout. Descriptive only: it reads weeks after
 * the decision date, so it never feeds the call.
 */
export function peadStage(
	after: readonly PriceBar[],
	up: boolean,
	watchWeeks = PEAD_WATCH_WEEKS,
): PeadStage {
	const weeks = weeklyCandles(after).slice(1, 1 + watchWeeks);
	let pullback: Week | undefined;
	for (const w of weeks) {
		if (!pullback) {
			if (up ? w.close < w.open : w.close > w.open) pullback = w;
			continue;
		}
		if (up ? w.high > pullback.high : w.low < pullback.low) return "BREAKOUT";
	}
	if (weeks.length >= watchWeeks) return "EXPIRED";
	return pullback ? "SIGNAL_READY" : "MONITORING";
}

/** After an earnings gap of 3% or more, bet on drift in the gap direction. */
export const pead: Method = {
	id: "pead",
	draft(input) {
		const out: Draft[] = [];
		for (const e of input.earnings) {
			const i = input.dates.indexOf(e.session);
			if (i < 1) continue;
			const gap = gapAt(input.sorted, i);
			if (Math.abs(gap) < PEAD_MIN_GAP) continue;
			const up = gap > 0;
			const stage = peadStage(input.sorted.slice(i), up);
			const event = input.eventAt.get(e.session);
			for (const horizon of PEAD_HORIZONS) {
				out.push({
					methodId: "pead",
					ticker: input.stock.ticker,
					asOf: e.session,
					start: "after",
					direction: up ? "up" : "down",
					horizon,
					strength: Math.round(Math.min(100, Math.abs(gap) * 1000)),
					label: stage,
					rationale: loc(
						`Earnings gap ${pct(gap)}: drift expected in the same direction. Weekly pattern seen afterwards: ${stage}.`,
						`Gap de résultats ${pctFr(gap)} : dérive attendue dans le même sens. Motif hebdomadaire observé ensuite : ${stage}.`,
					),
					...(event ? { eventId: event.id } : {}),
				});
			}
		}
		return out;
	},
};

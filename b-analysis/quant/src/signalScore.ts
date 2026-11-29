import type { PriceBar } from "@toolbox/b-analysis-core";
import { sortedBars, upperBound } from "./dates";
import { type Aligned, alignBars, fitAt } from "./marketModel";

export type SignalDirection = "up" | "down" | "neutral";

export interface WindowOutcome {
	endDate: string;
	ret: number;
	abnormal: number;
	threshold: number;
	mfe: number;
	mae: number;
	baselineHitRate: number;
	verdict: "right" | "wrong" | "partly";
}

const dirSign = (d: SignalDirection): number =>
	d === "up" ? 1 : d === "down" ? -1 : 0;
const sign = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);

/** Share of past h-session windows (ending at or before `last`) whose return went `direction`. */
export function sessionBaseline(
	bars: readonly PriceBar[],
	last: number,
	h: number,
	direction: SignalDirection,
): number {
	const d = dirSign(direction);
	let n = 0;
	let k = 0;
	for (let i = 0; i + h <= last; i++) {
		const r =
			(bars[i + h] as PriceBar).adjClose / (bars[i] as PriceBar).adjClose - 1;
		n++;
		if (sign(r) === d) k++;
	}
	return n > 0 ? k / n : 0.5;
}

/** Index of the last bar on or before `date`, or -1. */
export const barIndexAtOrBefore = (
	dates: readonly string[],
	date: string,
): number => upperBound(dates, date) - 1;

export interface Scorer {
	readonly aligned: Aligned;
	/**
	 * Decision at the close of `asOf`, judged over the next `h` sessions with the same rule as
	 * article predictions: right when the abnormal return goes the predicted way by more than
	 * residual std × √h, partly when only the raw return does.
	 */
	score(
		asOf: string,
		h: number,
		direction: SignalDirection,
		until: string,
	): WindowOutcome | "pending" | "unscorable";
}

export function createScorer(
	stock: readonly PriceBar[],
	market: readonly PriceBar[],
): Scorer {
	const aligned = alignBars(sortedBars(stock), market);
	const { bars, dates } = aligned;
	return {
		aligned,
		score(asOf, h, direction, until) {
			const d = dirSign(direction);
			if (d === 0) return "unscorable";
			const s = barIndexAtOrBefore(dates, asOf);
			if (s < 0) return "unscorable";
			const lastKnown = barIndexAtOrBefore(dates, until);
			const e = s + h;
			if (e > lastKnown || e >= bars.length) return "pending";
			const first = s + 1;
			const model = fitAt(aligned, first, dates[first] as string);
			const base = (bars[s] as PriceBar).adjClose;
			let abnormal = 0;
			let mfe = Number.NEGATIVE_INFINITY;
			let mae = Number.POSITIVE_INFINITY;
			for (let i = first; i <= e; i++) {
				const rs = aligned.rs[i];
				const rm = aligned.rm[i];
				if (rs !== undefined && rm !== undefined)
					abnormal += rs - model.alpha - model.beta * rm;
				const path = d * ((bars[i] as PriceBar).adjClose / base - 1);
				mfe = Math.max(mfe, path);
				mae = Math.min(mae, path);
			}
			const ret = (bars[e] as PriceBar).adjClose / base - 1;
			const threshold = model.residualStd * Math.sqrt(h);
			const verdict =
				sign(abnormal) === d && Math.abs(abnormal) > threshold
					? "right"
					: sign(ret) === d
						? "partly"
						: "wrong";
			return {
				endDate: dates[e] as string,
				ret,
				abnormal,
				threshold,
				mfe,
				mae,
				baselineHitRate: sessionBaseline(bars, s, h, direction),
				verdict,
			};
		},
	};
}

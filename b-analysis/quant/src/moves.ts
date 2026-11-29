import type { PriceBar } from "@toolbox/b-analysis-core";
import { lowerBound, upperBound } from "./dates";
import { alignBars, fitAt, volumeRatioAt } from "./marketModel";

export interface Move {
	date: string;
	/** raw daily return */
	ret: number;
	/** abnormal return vs the market model */
	ar: number;
	zScore: number;
	volumeRatio: number;
	/** |open / prevClose - 1| > gapThreshold, on split-adjusted prices */
	gap: boolean;
	gapPct: number;
	/** the market model used the alpha=0, beta=1 fallback */
	fallback: boolean;
}

export interface MoveOptions {
	z: number;
	minAbsAr: number;
	gapThreshold: number;
	/** report gap days as moves even when the z-score is ordinary */
	includeGaps: boolean;
	/** skip days whose model has fewer observations (z would be unreliable) */
	minObs: number;
	/** only scan days in [from, to] */
	from?: string;
	to?: string;
}

export const MOVE_DEFAULTS: MoveOptions = {
	z: 2.0,
	minAbsAr: 0.03,
	gapThreshold: 0.03,
	includeGaps: false,
	minObs: 60,
};

// The open is put on the adjClose scale with the same day's adjustment factor, so a split
// day doesn't show up as a -90% gap.
export const adjustedGap = (bar: PriceBar, prev: PriceBar): number => {
	if (!(bar.close > 0 && bar.open > 0 && prev.adjClose > 0)) return 0;
	return (bar.open * bar.adjClose) / bar.close / prev.adjClose - 1;
};

/** Days whose abnormal return is statistically unusual (|z| >= z and |ar| >= minAbsAr). */
export function detectMoves(
	stock: readonly PriceBar[],
	market: readonly PriceBar[],
	opts: Partial<MoveOptions> = {},
): Move[] {
	const o = { ...MOVE_DEFAULTS, ...opts };
	const a = alignBars(stock, market);
	const start = Math.max(1, o.from ? lowerBound(a.dates, o.from) : 1);
	const end = o.to ? upperBound(a.dates, o.to) : a.dates.length;
	const out: Move[] = [];
	for (let i = start; i < end; i++) {
		const s = a.rs[i];
		const m = a.rm[i];
		if (s === undefined || m === undefined) continue;
		const bar = a.bars[i] as PriceBar;
		const gapPct = adjustedGap(bar, a.bars[i - 1] as PriceBar);
		const gap = Math.abs(gapPct) > o.gapThreshold;
		const model = fitAt(a, i, bar.date);
		if (model.n < o.minObs) continue;
		const ar = s - model.alpha - model.beta * m;
		const zScore = model.residualStd > 0 ? ar / model.residualStd : 0;
		const significant = Math.abs(zScore) >= o.z && Math.abs(ar) >= o.minAbsAr;
		if (!significant && !(o.includeGaps && gap)) continue;
		out.push({
			date: bar.date,
			ret: s,
			ar,
			zScore,
			volumeRatio: volumeRatioAt(a.bars, i),
			gap,
			gapPct,
			fallback: model.fallback,
		});
	}
	return out;
}

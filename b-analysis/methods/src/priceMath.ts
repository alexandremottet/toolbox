import type { PriceBar } from "@toolbox/b-analysis-core";

export const close = (bars: readonly PriceBar[], i: number): number =>
	(bars[i] as PriceBar).adjClose;

export const avgVolume = (
	bars: readonly PriceBar[],
	from: number,
	to: number,
): number => {
	let s = 0;
	let n = 0;
	for (let i = Math.max(0, from); i <= to && i < bars.length; i++) {
		s += (bars[i] as PriceBar).volume;
		n++;
	}
	return n ? s / n : 0;
};

export const smaClose = (
	bars: readonly PriceBar[],
	i: number,
	n: number,
): number | undefined => {
	if (i < n - 1) return undefined;
	let s = 0;
	for (let j = i - n + 1; j <= i; j++) s += (bars[j] as PriceBar).adjClose;
	return s / n;
};

/** Open of bar i against the previous close; prices are adjusted on the same scale. */
export const gapAt = (bars: readonly PriceBar[], i: number): number => {
	const prev = bars[i - 1];
	const bar = bars[i];
	if (!prev || !bar || !(prev.adjClose > 0) || !(bar.open > 0)) return 0;
	return bar.open / prev.adjClose - 1;
};

/** Where the close sits in the day's range, 0 (low) to 1 (high). */
export const closeLocation = (bar: PriceBar): number =>
	bar.high > bar.low ? (bar.close - bar.low) / (bar.high - bar.low) : 0.5;

/** First score whose threshold `x` reaches, scanning from the top. */
export const tier = (
	x: number,
	steps: readonly (readonly [number, number])[],
	floor: number,
): number => {
	for (const [min, score] of steps) if (x >= min) return score;
	return floor;
};

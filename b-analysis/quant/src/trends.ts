import type { PriceBar } from "@toolbox/b-analysis-core";
import { sortedBars } from "./dates";

export interface TrendSegment {
	start: string;
	end: string;
	direction: "up" | "down";
	/** adjClose(end) / adjClose(start) - 1 */
	changePct: number;
	/** largest move against the trend inside it, as a positive decimal */
	maxDrawdownPct: number;
	/** trading days from start to end */
	days: number;
}

export interface TrendOptions {
	minDays: number;
	minChange: number;
	reversal: number;
}

export const TREND_DEFAULTS: TrendOptions = {
	minDays: 15,
	minChange: 0.15,
	reversal: 0.08,
};

type Dir = 1 | -1;

/** Zig-zag pivots: a pivot is confirmed once price reverses `reversal` from the running extreme. */
export function zigzagPivots(
	values: readonly number[],
	reversal: number,
): number[] {
	if (values.length < 2) return [];
	const v = (i: number) => values[i] as number;
	let dir: 0 | Dir = 0;
	let minIdx = 0;
	let maxIdx = 0;
	let ext = 0;
	const pivots: number[] = [];
	for (let i = 1; i < values.length; i++) {
		if (dir === 0) {
			if (v(i) > v(maxIdx)) maxIdx = i;
			if (v(i) < v(minIdx)) minIdx = i;
			if (maxIdx === i && minIdx < i && v(i) / v(minIdx) - 1 >= reversal) {
				pivots.push(minIdx);
				dir = 1;
				ext = i;
			} else if (
				minIdx === i &&
				maxIdx < i &&
				v(i) / v(maxIdx) - 1 <= -reversal
			) {
				pivots.push(maxIdx);
				dir = -1;
				ext = i;
			}
		} else if (dir === 1) {
			if (v(i) > v(ext)) ext = i;
			else if (v(i) / v(ext) - 1 <= -reversal) {
				pivots.push(ext);
				dir = -1;
				ext = i;
			}
		} else {
			if (v(i) < v(ext)) ext = i;
			else if (v(i) / v(ext) - 1 >= reversal) {
				pivots.push(ext);
				dir = 1;
				ext = i;
			}
		}
	}
	if (dir !== 0) pivots.push(ext);
	return pivots;
}

const legOk = (
	values: readonly number[],
	p: number,
	q: number,
	o: TrendOptions,
): boolean =>
	q - p >= o.minDays &&
	Math.abs((values[q] as number) / (values[p] as number) - 1) >= o.minChange;

/**
 * Removes short counter-moves inside a continuing trend: an insignificant leg between two legs
 * of the other direction is absorbed when the trend carries on past it.
 */
const simplify = (
	values: readonly number[],
	pivots: number[],
	o: TrendOptions,
): number[] => {
	const p = [...pivots];
	const v = (k: number) => values[p[k] as number] as number;
	for (;;) {
		let best = -1;
		let bestSize = Number.POSITIVE_INFINITY;
		for (let k = 1; k + 2 < p.length; k++) {
			if (legOk(values, p[k] as number, p[k + 1] as number, o)) continue;
			const d: Dir = v(k) > v(k - 1) ? 1 : -1;
			const continues =
				d * (v(k + 2) - v(k)) >= 0 && d * (v(k + 1) - v(k - 1)) >= 0;
			if (!continues) continue;
			const size = Math.abs(v(k + 1) / v(k) - 1);
			if (size < bestSize) {
				bestSize = size;
				best = k;
			}
		}
		if (best < 0) return p;
		p.splice(best, 2);
	}
};

const adverse = (
	values: readonly number[],
	p: number,
	q: number,
	d: Dir,
): number => {
	let worst = 0;
	let ext = values[p] as number;
	for (let i = p; i <= q; i++) {
		const x = values[i] as number;
		if (d === 1) {
			ext = Math.max(ext, x);
			worst = Math.max(worst, 1 - x / ext);
		} else {
			ext = Math.min(ext, x);
			worst = Math.max(worst, x / ext - 1);
		}
	}
	return worst;
};

/** Zig-zag segmentation of adjClose into up/down trends that last and move enough. */
export function segmentTrends(
	prices: readonly PriceBar[],
	opts: Partial<TrendOptions> = {},
): TrendSegment[] {
	const o = { ...TREND_DEFAULTS, ...opts };
	const bars = sortedBars(prices).filter(
		(b) => Number.isFinite(b.adjClose) && b.adjClose > 0,
	);
	const values = bars.map((b) => b.adjClose);
	const pivots = simplify(values, zigzagPivots(values, o.reversal), o);
	const out: TrendSegment[] = [];
	for (let k = 0; k + 1 < pivots.length; k++) {
		const p = pivots[k] as number;
		const q = pivots[k + 1] as number;
		if (!legOk(values, p, q, o)) continue;
		const change = (values[q] as number) / (values[p] as number) - 1;
		const direction: Dir = change > 0 ? 1 : -1;
		out.push({
			start: (bars[p] as PriceBar).date,
			end: (bars[q] as PriceBar).date,
			direction: direction === 1 ? "up" : "down",
			changePct: change,
			maxDrawdownPct: adverse(values, p, q, direction),
			days: q - p,
		});
	}
	return out;
}

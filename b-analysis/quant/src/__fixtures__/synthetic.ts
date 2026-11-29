import type { PriceBar } from "@toolbox/b-analysis-core";
import { addCalendarDays, isWeekend } from "../dates";

/** mulberry32: small, fast, deterministic. */
export const prng = (seed: number): (() => number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

export const gaussian =
	(rand: () => number): (() => number) =>
	() => {
		const u = Math.max(rand(), Number.EPSILON);
		const v = rand();
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	};

/** `n` weekdays starting on/after `start`, minus `holidays`. */
export const weekdays = (
	start: string,
	n: number,
	holidays: readonly string[] = [],
): string[] => {
	const skip = new Set(holidays);
	const out: string[] = [];
	let d = start;
	while (out.length < n) {
		if (!isWeekend(d) && !skip.has(d)) out.push(d);
		d = addCalendarDays(d, 1);
	}
	return out;
};

/** Bars whose adjClose follows `returns` (returns[0] is ignored: the first bar is the base). */
export const barsFromReturns = (
	dates: readonly string[],
	returns: readonly number[],
	opts: { start?: number; volume?: number | ((i: number) => number) } = {},
): PriceBar[] => {
	let px = opts.start ?? 100;
	return dates.map((date, i) => {
		const prev = px;
		if (i > 0) px = prev * (1 + (returns[i] ?? 0));
		const volume =
			typeof opts.volume === "function"
				? opts.volume(i)
				: (opts.volume ?? 1_000_000);
		return {
			date,
			open: prev,
			high: Math.max(prev, px),
			low: Math.min(prev, px),
			close: px,
			adjClose: px,
			volume,
		};
	});
};

export interface SyntheticPair {
	dates: string[];
	market: PriceBar[];
	stock: PriceBar[];
	rm: number[];
	rs: number[];
}

/** stock = alpha + beta·market + noise, with optional planted shocks (date → extra return). */
export const syntheticPair = (opts: {
	seed: number;
	n: number;
	start?: string;
	alpha?: number;
	beta?: number;
	marketSigma?: number;
	noiseSigma?: number;
	marketDrift?: number;
	shocks?: Record<string, number>;
	holidays?: string[];
}): SyntheticPair => {
	const dates = weekdays(opts.start ?? "2020-01-02", opts.n, opts.holidays);
	const g = gaussian(prng(opts.seed));
	const alpha = opts.alpha ?? 0;
	const beta = opts.beta ?? 1;
	const ms = opts.marketSigma ?? 0.01;
	const ns = opts.noiseSigma ?? 0.01;
	const md = opts.marketDrift ?? 0.0003;
	const rm = dates.map((_, i) => (i === 0 ? 0 : md + ms * g()));
	const rs = dates.map((d, i) =>
		i === 0
			? 0
			: alpha + beta * (rm[i] as number) + ns * g() + (opts.shocks?.[d] ?? 0),
	);
	return {
		dates,
		rm,
		rs,
		market: barsFromReturns(dates, rm, { start: 400 }),
		stock: barsFromReturns(dates, rs, { start: 100 }),
	};
};

/** Piecewise-linear path in log space through (index, price) knots. */
export const pathThrough = (
	dates: readonly string[],
	knots: readonly [number, number][],
): PriceBar[] => {
	const values = dates.map((_, i) => {
		for (let k = 0; k + 1 < knots.length; k++) {
			const [i0, p0] = knots[k] as [number, number];
			const [i1, p1] = knots[k + 1] as [number, number];
			if (i >= i0 && i <= i1) return p0 * (p1 / p0) ** ((i - i0) / (i1 - i0));
		}
		return (knots[knots.length - 1] as [number, number])[1];
	});
	return dates.map((date, i) => {
		const px = values[i] as number;
		return {
			date,
			open: px,
			high: px,
			low: px,
			close: px,
			adjClose: px,
			volume: 1_000_000,
		};
	});
};

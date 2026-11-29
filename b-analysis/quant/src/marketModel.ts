import type { PriceBar, Reaction } from "@toolbox/b-analysis-core";
import { lowerBound, sortedBars } from "./dates";
import { dailyReturns } from "./returns";

export interface MarketModel {
	alpha: number;
	beta: number;
	residualStd: number;
	/** observations used */
	n: number;
	/** true when there were too few observations and alpha=0, beta=1 was used */
	fallback: boolean;
	estimationStart?: string;
	estimationEnd?: string;
}

export interface FitOptions {
	/** the window ends this many trading days before the event (default 11: window [-length-10, -11]) */
	gap?: number;
	/** below this many observations, fall back to alpha=0, beta=1 (default 120) */
	minObs?: number;
}

export const ESTIMATION_DEFAULTS = {
	length: 250,
	gap: 11,
	minObs: 120,
} as const;

export class LookAheadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "LookAheadError";
	}
}

/** A benchmark series with its symbol, so a Reaction can record which one was used. */
export interface Benchmark {
	symbol: string;
	prices: readonly PriceBar[];
}

export interface OlsResult {
	alpha: number;
	beta: number;
	residualStd: number;
	n: number;
}

/** OLS of y on x with intercept; residualStd = sqrt(SSR / (n - 2)). */
export function ols(
	xs: readonly number[],
	ys: readonly number[],
): OlsResult | undefined {
	const n = Math.min(xs.length, ys.length);
	if (n < 3) return undefined;
	let mx = 0;
	let my = 0;
	for (let i = 0; i < n; i++) {
		mx += xs[i] as number;
		my += ys[i] as number;
	}
	mx /= n;
	my /= n;
	let sxx = 0;
	let sxy = 0;
	for (let i = 0; i < n; i++) {
		const dx = (xs[i] as number) - mx;
		sxx += dx * dx;
		sxy += dx * ((ys[i] as number) - my);
	}
	if (!(sxx > 0)) return undefined;
	const beta = sxy / sxx;
	const alpha = my - beta * mx;
	let ssr = 0;
	for (let i = 0; i < n; i++) {
		const e = (ys[i] as number) - alpha - beta * (xs[i] as number);
		ssr += e * e;
	}
	return { alpha, beta, residualStd: Math.sqrt(ssr / (n - 2)), n };
}

const sampleStd = (xs: readonly number[]): number => {
	if (xs.length < 2) return 0;
	const m = xs.reduce((s, x) => s + x, 0) / xs.length;
	return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};

/** Stock bars with their own and the benchmark's daily return on the same date. */
export interface Aligned {
	bars: PriceBar[];
	dates: string[];
	rs: (number | undefined)[];
	rm: (number | undefined)[];
}

export function alignBars(
	stock: readonly PriceBar[],
	market: readonly PriceBar[],
): Aligned {
	const bars = sortedBars(stock);
	const sr = dailyReturns(bars);
	const mr = dailyReturns(market);
	const dates = bars.map((b) => b.date);
	return {
		bars,
		dates,
		rs: dates.map((d) => sr.get(d)),
		rm: dates.map((d) => mr.get(d)),
	};
}

/** Fit with the event at stock-bar index `e` (bars before e only). */
export function fitAt(
	a: Aligned,
	e: number,
	eventDate: string,
	length: number = ESTIMATION_DEFAULTS.length,
	opts: FitOptions = {},
): MarketModel {
	const gap = opts.gap ?? ESTIMATION_DEFAULTS.gap;
	const minObs = opts.minObs ?? ESTIMATION_DEFAULTS.minObs;
	const last = e - gap;
	const first = Math.max(0, last - length + 1);
	const xs: number[] = [];
	const ys: number[] = [];
	let estimationStart: string | undefined;
	let estimationEnd: string | undefined;
	for (let i = first; i <= last && i < a.dates.length; i++) {
		const d = a.dates[i] as string;
		if (d >= eventDate) {
			throw new LookAheadError(
				`estimation day ${d} is not before the event ${eventDate}`,
			);
		}
		const s = a.rs[i];
		const m = a.rm[i];
		if (s === undefined || m === undefined) continue;
		xs.push(m);
		ys.push(s);
		estimationStart ??= d;
		estimationEnd = d;
	}
	const range = {
		...(estimationStart ? { estimationStart } : {}),
		...(estimationEnd ? { estimationEnd } : {}),
	};
	const fit = xs.length >= minObs ? ols(xs, ys) : undefined;
	if (fit) return { ...fit, fallback: false, ...range };
	const resid = ys.map((y, i) => y - (xs[i] as number));
	return {
		alpha: 0,
		beta: 1,
		residualStd: sampleStd(resid),
		n: xs.length,
		fallback: true,
		...range,
	};
}

/**
 * Market model fitted on the `length` trading days ending 11 sessions before `eventDate`
 * (window [-length-10, -11]), so the estimation never sees the event window.
 */
export function fitMarketModel(
	stock: readonly PriceBar[],
	market: readonly PriceBar[],
	eventDate: string,
	length: number = ESTIMATION_DEFAULTS.length,
	opts: FitOptions = {},
): MarketModel {
	const a = alignBars(stock, market);
	return fitAt(a, lowerBound(a.dates, eventDate), eventDate, length, opts);
}

const arAt = (
	a: Aligned,
	model: MarketModel,
	i: number,
): number | undefined => {
	const s = a.rs[i];
	const m = a.rm[i];
	return s === undefined || m === undefined
		? undefined
		: s - model.alpha - model.beta * m;
};

/** Daily abnormal returns over `days` stock sessions from `from`; dates without both returns are skipped. */
export function abnormalReturns(
	stock: readonly PriceBar[],
	market: readonly PriceBar[],
	model: MarketModel,
	from: string,
	days: number,
): { date: string; ar: number }[] {
	const a = alignBars(stock, market);
	const out: { date: string; ar: number }[] = [];
	const i0 = lowerBound(a.dates, from);
	for (let i = i0; i < Math.min(i0 + days, a.dates.length); i++) {
		const ar = arAt(a, model, i);
		if (ar !== undefined) out.push({ date: a.dates[i] as string, ar });
	}
	return out;
}

export const car = (ars: readonly { ar: number }[]): number =>
	ars.reduce((s, x) => s + x.ar, 0);

const sumAr = (
	a: Aligned,
	model: MarketModel,
	from: number,
	to: number,
): number => {
	let s = 0;
	for (let i = from; i <= to && i < a.dates.length; i++)
		s += arAt(a, model, i) ?? 0;
	return s;
};

/** volume(i) / mean volume over the previous `lookback` sessions; 0 when there is no history. */
export const volumeRatioAt = (
	bars: readonly PriceBar[],
	i: number,
	lookback = 20,
): number => {
	const prev = bars.slice(Math.max(0, i - lookback), i).map((b) => b.volume);
	const avg = prev.reduce((s, v) => s + v, 0) / (prev.length || 1);
	const v = bars[i]?.volume ?? 0;
	return avg > 0 ? v / avg : 0;
};

const asBenchmark = (
	b: readonly PriceBar[] | Benchmark,
	symbol: string,
): Benchmark => (Array.isArray(b) ? { symbol, prices: b } : (b as Benchmark));

export function reactionWithModel(
	stock: readonly PriceBar[],
	market: readonly PriceBar[] | Benchmark,
	sector: readonly PriceBar[] | Benchmark | undefined,
	sessionDate: string,
): { reaction: Reaction; model: MarketModel } {
	const bench = sector
		? asBenchmark(sector, "sector")
		: asBenchmark(market, "SPY");
	const a = alignBars(stock, bench.prices);
	const e = lowerBound(a.dates, sessionDate);
	if (e >= a.bars.length)
		throw new RangeError(`no stock bar on or after ${sessionDate}`);
	if (e === 0) throw new RangeError(`no close before ${sessionDate}`);
	const session = a.dates[e] as string;
	const model = fitAt(a, e, session);
	const base = (a.bars[e - 1] as PriceBar).adjClose;
	const lastIdx = a.bars.length - 1;
	const ret = (n: number) =>
		(a.bars[Math.min(e + n - 1, lastIdx)] as PriceBar).adjClose / base - 1;
	const ar0 = arAt(a, model, e) ?? 0;
	return {
		model,
		reaction: {
			sessionDate: session,
			ret: { d1: ret(1), d5: ret(5), d20: ret(20) },
			abnormal: {
				d1: ar0,
				d5: sumAr(a, model, e, e + 4),
				d20: sumAr(a, model, e, e + 19),
			},
			car: sumAr(a, model, e, e + 5),
			zScore: model.residualStd > 0 ? ar0 / model.residualStd : 0,
			volumeRatio: volumeRatioAt(a.bars, e),
			benchmark: bench.symbol,
		},
	};
}

/**
 * The reaction to an event at `sessionDate`. The sector benchmark replaces the market when
 * given. Pass `{ symbol, prices }` to record the benchmark symbol (bare arrays: 'SPY' / 'sector').
 */
export function reaction(
	stock: readonly PriceBar[],
	market: readonly PriceBar[] | Benchmark,
	sector: readonly PriceBar[] | Benchmark | undefined,
	sessionDate: string,
): Reaction {
	return reactionWithModel(stock, market, sector, sessionDate).reaction;
}

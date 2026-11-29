import type { Event, PriceBar, Stock } from "@toolbox/b-analysis-core";
import type { StockInput } from "../types";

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

export const gaussian = (rand: () => number) => () => {
	const u = Math.max(rand(), Number.EPSILON);
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
};

const DAY = 86_400_000;
export const weekdays = (start: string, n: number): string[] => {
	const out: string[] = [];
	let t = Date.UTC(
		Number(start.slice(0, 4)),
		Number(start.slice(5, 7)) - 1,
		Number(start.slice(8, 10)),
	);
	while (out.length < n) {
		const d = new Date(t);
		const wd = d.getUTCDay();
		if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
		t += DAY;
	}
	return out;
};

export interface Shock {
	/** extra close-to-close return on that session */
	ret: number;
	/** share of `ret` that shows up at the open (a gap) */
	gapShare?: number;
	volume?: number;
}

/** Bars with opens, ranges and volumes; `shocks` maps a session index to an extra move. */
export const makeBars = (
	dates: readonly string[],
	returns: readonly number[],
	shocks: Record<number, Shock> = {},
	start = 100,
): PriceBar[] => {
	let px = start;
	return dates.map((date, i) => {
		const prev = px;
		const shock = shocks[i];
		if (i > 0) px = prev * (1 + (returns[i] ?? 0) + (shock?.ret ?? 0));
		const open = shock
			? prev * (1 + shock.ret * (shock.gapShare ?? 0.8))
			: prev;
		const high = Math.max(open, px) * 1.002;
		const low = Math.min(open, px) * 0.998;
		return {
			date,
			open,
			high,
			low,
			close: px,
			adjClose: px,
			volume: shock?.volume ?? 1_000_000,
		};
	});
};

export const pair = (
	seed: number,
	n: number,
	shocks: Record<number, Shock> = {},
	beta = 1,
) => {
	const g = gaussian(prng(seed));
	const dates = weekdays("2019-01-02", n);
	const rm = dates.map((_, i) => (i === 0 ? 0 : 0.0003 + 0.01 * g()));
	const rs = dates.map((_, i) =>
		i === 0 ? 0 : beta * (rm[i] as number) + 0.01 * g(),
	);
	return {
		dates,
		market: makeBars(dates, rm, {}, 300),
		stock: makeBars(dates, rs, shocks),
	};
};

export const stock = (ticker = "TST", analyzedFrom?: string): Stock => ({
	ticker,
	fmpSymbol: ticker,
	name: ticker,
	exchange: "NASDAQ",
	currency: "USD",
	timezone: "America/New_York",
	benchmark: "SPY",
	groups: [],
	...(analyzedFrom ? { analyzedFrom } : {}),
});

export const event = (
	id: string,
	sessionDate: string,
	over: Partial<Event> = {},
): Event => ({
	id,
	tickers: ["TST"],
	date: sessionDate,
	category: "earnings",
	title: { en: "Results", fr: "Résultats" },
	summary: { en: "Quarterly results", fr: "Résultats trimestriels" },
	reasoning: { en: "", fr: "" },
	sources: [],
	expectedImpact: "up",
	confidence: 0.8,
	reaction: {
		sessionDate,
		ret: { d1: 0, d5: 0, d20: 0 },
		abnormal: { d1: 0, d5: 0, d20: 0 },
		car: 0,
		zScore: 0,
		volumeRatio: 1,
		benchmark: "SPY",
	},
	expectations: [],
	confounded: false,
	confoundedBy: [],
	...over,
});

export const input = (
	over: Partial<StockInput> & Pick<StockInput, "bars">,
): StockInput => ({
	stock: stock(),
	events: [],
	predictions: [],
	earnings: [],
	grades: [],
	...over,
});

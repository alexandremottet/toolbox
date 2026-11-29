import { ReactionSchema } from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import { barsFromReturns, syntheticPair } from "./__fixtures__/synthetic";
import {
	LookAheadError,
	abnormalReturns,
	car,
	fitMarketModel,
	ols,
	reaction,
	reactionWithModel,
} from "./marketModel";

describe("ols", () => {
	it("recovers an exact line with zero residual", () => {
		const xs = [0.01, -0.02, 0.005, 0.03, -0.01];
		const ys = xs.map((x) => 0.002 + 1.7 * x);
		const fit = ols(xs, ys);
		expect(fit?.beta).toBeCloseTo(1.7, 12);
		expect(fit?.alpha).toBeCloseTo(0.002, 12);
		expect(fit?.residualStd).toBeCloseTo(0, 12);
		expect(fit?.n).toBe(5);
	});
	it("matches a hand-computed regression", () => {
		// x = 1..5, y = [2, 4, 5, 4, 5]: beta = 0.6, alpha = 2.2, SSR = 2.4 → s = sqrt(2.4/3)
		const fit = ols([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]);
		expect(fit?.beta).toBeCloseTo(0.6, 12);
		expect(fit?.alpha).toBeCloseTo(2.2, 12);
		expect(fit?.residualStd).toBeCloseTo(Math.sqrt(0.8), 12);
	});
	it("is undefined with constant x or too few points", () => {
		expect(ols([1, 1, 1, 1], [1, 2, 3, 4])).toBeUndefined();
		expect(ols([1, 2], [1, 2])).toBeUndefined();
	});
});

describe("fitMarketModel", () => {
	// market vol 1.2%/day, idiosyncratic 0.3%/day → SE(beta) ≈ 0.016 over 250 days, so ±0.05 ≈ 3 SE
	const pair = syntheticPair({
		seed: 42,
		n: 400,
		alpha: 0.001,
		beta: 1.5,
		marketSigma: 0.012,
		noiseSigma: 0.003,
	});
	const event = pair.dates[350] as string;

	it("recovers beta ≈ 1.5 on stock = 0.001 + 1.5·market + noise", () => {
		const m = fitMarketModel(pair.stock, pair.market, event);
		expect(m.fallback).toBe(false);
		expect(m.n).toBe(250);
		expect(Math.abs(m.beta - 1.5)).toBeLessThan(0.05);
		expect(Math.abs(m.alpha - 0.001)).toBeLessThan(0.0015);
		expect(m.residualStd).toBeGreaterThan(0.0027);
		expect(m.residualStd).toBeLessThan(0.0033);
	});
	it("recovers beta across several seeds", () => {
		for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
			const p = syntheticPair({
				seed,
				n: 300,
				alpha: 0.001,
				beta: 1.5,
				marketSigma: 0.012,
				noiseSigma: 0.005,
			});
			const m = fitMarketModel(p.stock, p.market, p.dates[280] as string);
			expect(Math.abs(m.beta - 1.5)).toBeLessThan(0.08);
		}
	});
	it("uses the window [-260, -11] of trading days before the event", () => {
		const m = fitMarketModel(pair.stock, pair.market, event);
		expect(m.estimationEnd).toBe(pair.dates[350 - 11]);
		expect(m.estimationStart).toBe(pair.dates[350 - 260]);
	});
	it("a custom length shortens the window", () => {
		const m = fitMarketModel(pair.stock, pair.market, event, 150);
		expect(m.n).toBe(150);
		expect(m.estimationStart).toBe(pair.dates[350 - 160]);
	});
	it("ignores everything from the event on (a crash after the window changes nothing)", () => {
		const crashed = pair.stock.map((b, i) =>
			i >= 345 ? { ...b, adjClose: b.adjClose * 0.3 } : b,
		);
		expect(fitMarketModel(crashed, pair.market, event)).toEqual(
			fitMarketModel(pair.stock, pair.market, event),
		);
	});
	it("works when the event date is not a trading day", () => {
		const m = fitMarketModel(pair.stock, pair.market, "2030-01-01");
		expect(m.n).toBe(250);
		expect(m.estimationEnd).toBe(pair.dates[pair.dates.length - 11]);
	});
	it("falls back to alpha=0, beta=1 with fewer than 120 observations", () => {
		const m = fitMarketModel(
			pair.stock,
			pair.market,
			pair.dates[100] as string,
		);
		expect(m.fallback).toBe(true);
		expect(m.alpha).toBe(0);
		expect(m.beta).toBe(1);
		expect(m.n).toBe(89); // returns on days 1..89
		expect(m.residualStd).toBeGreaterThan(0);
	});
	it("falls back with exactly 119 and fits with exactly 120 observations", () => {
		expect(
			fitMarketModel(pair.stock, pair.market, pair.dates[130] as string)
				.fallback,
		).toBe(true);
		const m = fitMarketModel(
			pair.stock,
			pair.market,
			pair.dates[131] as string,
		);
		expect(m.n).toBe(120);
		expect(m.fallback).toBe(false);
	});
	it("falls back with no data at all and does not crash", () => {
		const m = fitMarketModel([], [], "2024-01-01");
		expect(m).toMatchObject({
			alpha: 0,
			beta: 1,
			n: 0,
			residualStd: 0,
			fallback: true,
		});
	});
	it("only counts dates present in both series", () => {
		const sparseMarket = pair.market.filter((_, i) => i % 2 === 0);
		const m = fitMarketModel(pair.stock, sparseMarket, event);
		expect(m.n).toBeLessThan(250);
	});
	it("look-ahead guard: throws if any estimation day is on/after the event", () => {
		expect(() =>
			fitMarketModel(pair.stock, pair.market, event, 250, { gap: 0 }),
		).toThrow(LookAheadError);
		expect(() =>
			fitMarketModel(pair.stock, pair.market, event, 250, { gap: -3 }),
		).toThrow(LookAheadError);
		expect(() =>
			fitMarketModel(pair.stock, pair.market, event, 250, { gap: 1 }),
		).not.toThrow();
	});
});

describe("abnormalReturns / car", () => {
	it("a stock that moves exactly like the market has AR ≈ 0", () => {
		const p = syntheticPair({
			seed: 7,
			n: 320,
			beta: 1,
			alpha: 0,
			noiseSigma: 0,
		});
		const stock = barsFromReturns(p.dates, p.rm, { start: 50 });
		const event = p.dates[300] as string;
		const m = fitMarketModel(stock, p.market, event);
		expect(m.beta).toBeCloseTo(1, 9);
		const ars = abnormalReturns(stock, p.market, m, event, 10);
		expect(ars).toHaveLength(10);
		for (const x of ars) expect(Math.abs(x.ar)).toBeLessThan(1e-12);
		expect(Math.abs(car(ars))).toBeLessThan(1e-11);
	});
	it("AR = rs - alpha - beta·rm", () => {
		const p = syntheticPair({ seed: 9, n: 300, beta: 1.2 });
		const model = {
			alpha: 0.001,
			beta: 1.2,
			residualStd: 0.01,
			n: 250,
			fallback: false,
		};
		const [first] = abnormalReturns(
			p.stock,
			p.market,
			model,
			p.dates[280] as string,
			1,
		);
		expect(first?.date).toBe(p.dates[280]);
		expect(first?.ar).toBeCloseTo(
			(p.rs[280] as number) - 0.001 - 1.2 * (p.rm[280] as number),
			10,
		);
	});
	it("truncates at the end of the data", () => {
		const p = syntheticPair({ seed: 9, n: 300 });
		const model = {
			alpha: 0,
			beta: 1,
			residualStd: 0.01,
			n: 0,
			fallback: true,
		};
		expect(
			abnormalReturns(p.stock, p.market, model, p.dates[297] as string, 10),
		).toHaveLength(3);
	});
	it("car sums", () => {
		expect(car([{ ar: 0.01 }, { ar: -0.005 }, { ar: 0.002 }])).toBeCloseTo(
			0.007,
			15,
		);
		expect(car([])).toBe(0);
	});
});

describe("reaction", () => {
	const p = syntheticPair({
		seed: 11,
		n: 320,
		alpha: 0,
		beta: 1.3,
		noiseSigma: 0.01,
		shocks: {},
	});
	const e = 290;
	const session = p.dates[e] as string;
	const shocked = syntheticPair({
		seed: 11,
		n: 320,
		beta: 1.3,
		noiseSigma: 0.01,
		shocks: { [session]: 0.08 },
	});

	it("matches the definitions of ret / abnormal / car / zScore", () => {
		const { reaction: r, model } = reactionWithModel(
			shocked.stock,
			shocked.market,
			undefined,
			session,
		);
		const px = (i: number) => shocked.stock[i]?.adjClose as number;
		expect(r.sessionDate).toBe(session);
		expect(r.ret.d1).toBeCloseTo(px(e) / px(e - 1) - 1, 12);
		expect(r.ret.d5).toBeCloseTo(px(e + 4) / px(e - 1) - 1, 12);
		expect(r.ret.d20).toBeCloseTo(px(e + 19) / px(e - 1) - 1, 12);
		const ar = (i: number) =>
			(shocked.rs[i] as number) -
			model.alpha -
			model.beta * (shocked.rm[i] as number);
		const sum = (a: number, b: number) => {
			let s = 0;
			for (let i = a; i <= b; i++) s += ar(i);
			return s;
		};
		expect(r.abnormal.d1).toBeCloseTo(ar(e), 12);
		expect(r.abnormal.d5).toBeCloseTo(sum(e, e + 4), 12);
		expect(r.abnormal.d20).toBeCloseTo(sum(e, e + 19), 12);
		expect(r.car).toBeCloseTo(sum(e, e + 5), 12);
		expect(r.zScore).toBeCloseTo(ar(e) / model.residualStd, 12);
		expect(r.zScore).toBeGreaterThan(4);
		expect(r.benchmark).toBe("SPY");
		expect(ReactionSchema.parse(r)).toEqual(r);
	});
	it("the event day itself is not in the estimation window", () => {
		const a = reactionWithModel(
			shocked.stock,
			shocked.market,
			undefined,
			session,
		).model;
		const b = reactionWithModel(p.stock, p.market, undefined, session).model;
		expect(a).toEqual(b);
	});
	it("records the benchmark symbol and prefers the sector when given", () => {
		const spy = { symbol: "SPY", prices: p.market };
		const soxx = { symbol: "SOXX", prices: p.market };
		expect(reaction(p.stock, spy, undefined, session).benchmark).toBe("SPY");
		expect(reaction(p.stock, spy, soxx, session).benchmark).toBe("SOXX");
		expect(reaction(p.stock, p.market, p.market, session).benchmark).toBe(
			"sector",
		);
	});
	it("uses what is available near the end of the data", () => {
		const last = p.dates[p.dates.length - 2] as string;
		const r = reaction(p.stock, p.market, undefined, last);
		const px = (i: number) => p.stock[i]?.adjClose as number;
		const n = p.stock.length;
		expect(r.ret.d20).toBeCloseTo(px(n - 1) / px(n - 3) - 1, 12);
		expect(r.ret.d5).toBe(r.ret.d20);
		expect(Number.isFinite(r.car)).toBe(true);
	});
	it("computes the volume ratio against the previous 20 sessions", () => {
		const stock = p.stock.map((b, i) => ({
			...b,
			volume: i === e ? 3_000_000 : 1_000_000,
		}));
		expect(
			reaction(stock, p.market, undefined, session).volumeRatio,
		).toBeCloseTo(3, 12);
	});
	it("falls back without enough history and still returns a valid reaction", () => {
		const r = reaction(p.stock, p.market, undefined, p.dates[30] as string);
		expect(ReactionSchema.safeParse(r).success).toBe(true);
	});
	it("throws when there is no session or no previous close", () => {
		expect(() => reaction(p.stock, p.market, undefined, "2035-01-01")).toThrow(
			RangeError,
		);
		expect(() =>
			reaction(p.stock, p.market, undefined, p.dates[0] as string),
		).toThrow(RangeError);
	});
});

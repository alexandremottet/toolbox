import type { PriceBar, Signal } from "@toolbox/b-analysis-core";
import {
	MethodsSummarySchema,
	SignalsFileSchema,
} from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import { event, input, pair, stock } from "./__fixtures__/data";
import { runMethods } from "./run";
import { alphaOf, rateOf } from "./summary";

const sig = (over: Partial<Signal>): Signal => ({
	id: "x",
	methodId: "pead",
	ticker: "TST",
	asOf: "2020-01-02",
	start: "after",
	direction: "up",
	horizon: 5,
	rationale: { en: "", fr: "" },
	verdict: "right",
	...over,
});

describe("rateOf", () => {
	it("gives half credit to partly and a Wilson interval", () => {
		const r = rateOf([
			sig({ verdict: "right" }),
			sig({ verdict: "partly" }),
			sig({ verdict: "wrong" }),
			sig({ verdict: "pending" }),
		]);
		expect(r.n).toBe(3);
		expect(r.hitRate).toBeCloseTo(0.5);
		expect(r.ci[0]).toBeLessThan(0.5);
		expect(r.ci[1]).toBeGreaterThan(0.5);
	});
});

describe("alphaOf", () => {
	it("finds a residual edge in signals placed before planted abnormal runs", () => {
		const shocks: Record<number, { ret: number; gapShare: number }> = {};
		const asOfs: number[] = [];
		for (let k = 0; k < 25; k++) {
			const s = 300 + k * 40;
			asOfs.push(s);
			for (let j = 1; j <= 20; j++) shocks[s + j] = { ret: 0.004, gapShare: 0 };
		}
		const p = pair(9, 1400, shocks);
		const signals = asOfs.map((i) =>
			sig({ asOf: p.dates[i] as string, horizon: 20 }),
		);
		const a = alphaOf(
			signals,
			{ TST: p.stock },
			p.market,
			p.dates[1399] as string,
		);
		expect(a?.status).toBe("RESIDUAL_EDGE");
		expect(a?.tStat).toBeGreaterThan(2);
		// flat on the days without a signal, so beta ≈ share of exposed days
		expect(a?.beta).toBeGreaterThan(0.3);
		expect(a?.beta).toBeLessThan(0.7);
		expect(a?.exposedDays).toBe(500);
	});

	it("says insufficient evidence with few exposed days", () => {
		const p = pair(9, 400);
		const a = alphaOf(
			[sig({ asOf: p.dates[300] as string, horizon: 20 })],
			{ TST: p.stock },
			p.market,
			p.dates[399] as string,
		);
		expect(a?.status).toBe("INSUFFICIENT_EVIDENCE");
	});
});

describe("runMethods", () => {
	const p = pair(12, 900, {
		600: { ret: 0.08, volume: 4_000_000 },
		700: { ret: -0.07, volume: 4_000_000 },
	});
	const asOf = p.dates[850] as string;
	const out = runMethods({
		stocks: [
			input({
				stock: stock("TST", p.dates[400]),
				bars: p.stock,
				events: [
					event("e1", p.dates[600] as string),
					event("e2", p.dates[700] as string, {
						category: "guidance",
						expectedImpact: "down",
					}),
				],
				earnings: [
					{ session: p.dates[600] as string, source: "sec" },
					{ session: p.dates[700] as string, source: "sec" },
				],
			}),
		],
		market: p.market,
		benchmark: "SPY",
		asOf,
		generatedAt: "2026-11-19T00:00:00Z",
	});

	it("writes valid files and never decides after asOf or before the analyzed range", () => {
		const file = SignalsFileSchema.parse(out.files[0]);
		expect(file.signals.length).toBeGreaterThan(0);
		for (const s of file.signals) {
			expect(s.asOf <= asOf).toBe(true);
			expect(s.asOf >= (p.dates[400] as string)).toBe(true);
			if (s.outcome) expect(s.outcome.endDate <= asOf).toBe(true);
		}
		expect(new Set(file.signals.map((s) => s.id)).size).toBe(
			file.signals.length,
		);
		const methods = new Set(file.signals.map((s) => s.methodId));
		expect(methods.has("earnings_score")).toBe(true);
		expect(methods.has("pead")).toBe(true);
		expect(methods.has("catalyst_quality")).toBe(true);
	});

	it("summarizes per method, horizon and scope, with the regime spans", () => {
		const summary = MethodsSummarySchema.parse(out.summary);
		expect(summary.horizons).toEqual([5, 20, 60]);
		expect(
			summary.stats.some(
				(s) => s.ticker === "ALL" && s.methodId === "pead" && s.horizon === 60,
			),
		).toBe(true);
		expect(summary.regime.length).toBeGreaterThan(0);
		expect((summary.regime[0]?.from ?? "") >= (p.dates[400] as string)).toBe(
			true,
		);
	});

	it("is deterministic", () => {
		const again = runMethods({
			stocks: [
				input({
					stock: stock("TST", p.dates[400]),
					bars: [...p.stock].reverse() as PriceBar[],
					events: [
						event("e1", p.dates[600] as string),
						event("e2", p.dates[700] as string, {
							category: "guidance",
							expectedImpact: "down",
						}),
					],
					earnings: [
						{ session: p.dates[600] as string, source: "sec" },
						{ session: p.dates[700] as string, source: "sec" },
					],
				}),
			],
			market: p.market,
			benchmark: "SPY",
			asOf,
			generatedAt: "2026-11-19T00:00:00Z",
		});
		expect(again).toEqual(out);
	});
});

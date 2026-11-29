import type { EventCategory, Prediction } from "@toolbox/b-analysis-core";
import { createScorer } from "@toolbox/b-analysis-quant";
import { describe, expect, it } from "vitest";
import { event, input, makeBars, pair, weekdays } from "./__fixtures__/data";
import { analystConsensus, netRating } from "./analystConsensus";
import { articles } from "./articles";
import { catalystType, scoreEp } from "./catalystQuality";
import { earningsScore, gradeEarnings } from "./earningsScore";
import { moveCohortSignals, studyMoves } from "./moveCohort";
import { clusterItems, newsFailures, verdictOf } from "./newsFailure";
import { pead, peadStage } from "./pead";
import { dedupeSessions, prepare } from "./prepare";

describe("earnings score (earnings-trade-analyzer weights)", () => {
	it("weights the five factors and grades", () => {
		const top = gradeEarnings({
			gap: 0.11,
			preTrend: 0.16,
			volumeRatio: 2.1,
			ma200: 0.25,
			ma50: 0.12,
		});
		expect(top.score).toBe(100);
		expect(top.grade).toBe("A");
		const mid = gradeEarnings({
			gap: -0.06,
			preTrend: 0.02,
			volumeRatio: 1.3,
			ma200: 0.06,
			ma50: 0.01,
		});
		// 0.25·70 + 0.3·50 + 0.2·60 + 0.15·70 + 0.1·60
		expect(mid.score).toBeCloseTo(61, 5);
		expect(mid.grade).toBe("C");
	});

	it("calls the gap direction only for grades A and B, at the reaction close", () => {
		const p = pair(1, 400, { 300: { ret: 0.09, volume: 3_000_000 } });
		// a steady climb into the event so the trend and MA factors are strong
		const bars = p.stock.map((b, i) => {
			const f = 1.005 ** Math.min(i, 300);
			const volume = i > 280 && i <= 300 ? 2_500_000 : b.volume;
			return {
				...b,
				open: b.open * f,
				high: b.high * f,
				low: b.low * f,
				close: b.close * f,
				adjClose: b.adjClose * f,
				volume,
			};
		});
		const prep = prepare(
			input({
				bars,
				earnings: [{ session: p.dates[300] as string, source: "sec" }],
			}),
		);
		const drafts = earningsScore.draft(prep);
		expect(drafts).toHaveLength(2);
		expect(drafts[0]?.asOf).toBe(p.dates[300]);
		expect(["A", "B"]).toContain(drafts[0]?.grade);
		expect(drafts[0]?.direction).toBe("up");
		expect(drafts[0]?.start).toBe("after");
	});
});

describe("PEAD", () => {
	it("ignores gaps under 3% and emits 5/20/60 for bigger ones", () => {
		const p = pair(2, 300, { 250: { ret: 0.06 }, 260: { ret: 0.02 } });
		const prep = prepare(
			input({
				bars: p.stock,
				earnings: [
					{ session: p.dates[250] as string, source: "sec" },
					{ session: p.dates[260] as string, source: "sec" },
				],
			}),
		);
		const d = pead.draft(prep);
		expect(d.map((x) => x.horizon)).toEqual([5, 20, 60]);
		expect(d.every((x) => x.direction === "up")).toBe(true);
	});

	it("reads the weekly pullback and breakout", () => {
		const dates = weekdays("2024-01-01", 25);
		// week 1 up (event), week 2 red, week 3 higher high
		const px = [
			100, 101, 102, 103, 104, 104, 103, 102, 101, 100, 101, 103, 106, 108, 110,
		];
		const bars = dates.slice(0, px.length).map((date, i) => {
			const c = px[i] as number;
			const o = i === 5 ? 104.5 : (px[i - 1] ?? c);
			return {
				date,
				open: o,
				high: Math.max(o, c),
				low: Math.min(o, c),
				close: c,
				adjClose: c,
				volume: 1,
			};
		});
		expect(peadStage(bars, true)).toBe("BREAKOUT");
		expect(peadStage(bars.slice(0, 10), true)).toBe("SIGNAL_READY");
		expect(peadStage(bars.slice(0, 5), true)).toBe("MONITORING");
	});
});

describe("catalyst quality (Stockbee EP grid)", () => {
	it("maps categories and text to the skill catalyst types", () => {
		const e = (category: EventCategory, en = "x") =>
			event("e", "2024-01-02", {
				category,
				title: { en, fr: en },
				summary: { en: "", fr: "" },
			});
		expect(catalystType(e("guidance"))).toBe("guidance_change");
		expect(
			catalystType(e("earnings", "Nvidia beats and raises its outlook")),
		).toBe("guidance_change");
		expect(catalystType(e("earnings", "Apple results in line"))).toBe(
			"earnings",
		);
		expect(
			catalystType(e("other_catalyst", "Wins a multi-year contract")),
		).toBe("major_contract");
		expect(catalystType(e("scandal_governance"))).toBe("unknown");
	});

	it("needs both a strong catalyst and price/volume confirmation", () => {
		const p = pair(3, 200, {
			150: { ret: 0.1, volume: 6_000_000 },
			160: { ret: 0.1, volume: 6_000_000 },
		});
		const strong = scoreEp(
			event("a", p.dates[150] as string, { category: "guidance" }),
			p.stock,
			150,
		);
		const weak = scoreEp(
			event("b", p.dates[160] as string, { category: "operational_incident" }),
			p.stock,
			160,
		);
		expect(strong?.state).toMatch(/ACTIONABLE_DAY1|DAY1_WATCH/);
		expect(weak?.state).toBe("REJECT");
		expect(strong?.direction).toBe(1);
	});
});

describe("news-reaction failure (drift test)", () => {
	it("matches the skill verdict thresholds", () => {
		expect(verdictOf(2, -5, 0).verdict).toBe("INSUFFICIENT_EVIDENCE");
		expect(verdictOf(4, -1.5, 0.25).verdict).toBe("CONFIRMED");
		expect(verdictOf(4, -1.44, 0).verdict).toBe("NOT_CONFIRMED");
		expect(verdictOf(4, -2, 0.5).verdict).toBe("NOT_CONFIRMED");
	});

	it("collapses overlapping 3-session windows, keeping the earliest z3", () => {
		const c = clusterItems([
			{ eventId: "a", i: 10, date: "d10", z3: 1 },
			{ eventId: "b", i: 12, date: "d12", z3: -3 },
			{ eventId: "c", i: 14, date: "d14", z3: 2 },
			{ eventId: "d", i: 20, date: "d20", z3: 0 },
		]);
		expect(c).toHaveLength(2);
		expect(c[0]?.first.z3).toBe(1);
		expect(c[0]?.members.map((m) => m.eventId)).toEqual(["a", "b", "c"]);
	});

	it("confirms when good news is met by significant drops, not on mixed news", () => {
		const idx = [300, 305, 310, 315];
		const shocks = Object.fromEntries(idx.map((i) => [i, { ret: -0.04 }]));
		const p = pair(4, 400, shocks);
		const events = idx.map((i, k) =>
			event(`e${k}`, p.dates[i] as string, { expectedImpact: "up" }),
		);
		const prep = prepare(input({ bars: p.stock, events }));
		const f = newsFailures(prep, p.market);
		expect(f).toHaveLength(1);
		expect(f[0]?.verdict).toBe("CONFIRMED");
		expect(f[0]?.actualReaction).toBe("FAILED_TO_RALLY");

		const up = Object.fromEntries(idx.map((i) => [i, { ret: 0.04 }]));
		const q = pair(4, 400, up);
		const g = newsFailures(prepare(input({ bars: q.stock, events })), q.market);
		expect(g[0]?.verdict).toBe("NOT_CONFIRMED");
		expect(g[0]?.actualReaction).toBe("RALLIED");
	});
});

describe("past-move cohorts", () => {
	it("uses only moves whose outcome was known before the date, and needs 10 of them", () => {
		const shocks: Record<number, { ret: number }> = {};
		for (let i = 0; i < 30; i++) shocks[200 + i * 40] = { ret: 0.06 };
		const p = pair(5, 1500, shocks);
		const prep = prepare(input({ bars: p.stock }));
		const moves = studyMoves(
			[{ input: prep, scorer: createScorer(prep.sorted, p.market) }],
			p.market,
			p.dates[1499] as string,
		);
		const drafts = moveCohortSignals(moves);
		for (const d of drafts) {
			const priorN = Number(d.label?.split(" ")[0]?.split("/")[1]);
			const matured = moves.filter((m) => {
				const f = m.forward.get(d.horizon);
				return (
					m.key.startsWith(d.direction === "neutral" ? "" : "") &&
					f &&
					f.endDate < d.asOf
				);
			});
			expect(priorN).toBeLessThanOrEqual(matured.length);
		}
		const early = drafts.find((d) => d.asOf === p.dates[200]);
		expect(early?.direction).toBe("neutral");
		expect(early?.label).toBe("0/0 too_few");
	});
});

describe("analyst consensus", () => {
	it("nets the ratings and calls a shift only from the following month", () => {
		expect(
			netRating({
				date: "",
				strongBuy: 1,
				buy: 0,
				hold: 0,
				sell: 0,
				strongSell: 0,
			}),
		).toBe(1);
		const dates = weekdays("2024-01-01", 120);
		const bars = makeBars(
			dates,
			dates.map(() => 0),
		);
		const grades = [
			{
				date: "2024-01-01",
				strongBuy: 5,
				buy: 10,
				hold: 10,
				sell: 0,
				strongSell: 0,
			},
			{
				date: "2024-02-01",
				strongBuy: 10,
				buy: 12,
				hold: 3,
				sell: 0,
				strongSell: 0,
			},
		];
		const d = analystConsensus.draft(prepare(input({ bars, grades })));
		expect(d[0]?.direction).toBe("up");
		expect(d[0]?.asOf).toBe("2024-03-01");
	});
});

describe("articles", () => {
	it("pools predictions on one event and decides at the close before the reaction", () => {
		const dates = weekdays("2024-01-01", 30);
		const bars = makeBars(
			dates,
			dates.map(() => 0),
		);
		const pred = (
			id: string,
			direction: "up" | "down",
			publishedAt: string,
			confidence = 0.8,
		): Prediction => ({
			id,
			eventId: "ev",
			ticker: "TST",
			source: {
				url: `u${id}`,
				publisher: `p${id}`,
				publishedAt,
				title: "",
				kind: "fmp_article",
			},
			claim: { en: "", fr: "" },
			quote: "",
			direction,
			horizonDays: 30,
			confidence,
			verdict: "pending",
		});
		const d = articles.draft(
			prepare(
				input({
					bars,
					predictions: [
						pred("1", "up", "2024-01-08T20:00:00Z"),
						pred("2", "up", "2024-01-09T12:00:00Z"),
						pred("3", "down", "2024-01-09T13:00:00Z", 0.5),
					],
				}),
			),
		);
		expect(d).toHaveLength(2);
		expect(d[0]?.direction).toBe("up");
		expect(d[0]?.label).toBe("2/3");
		// 2024-01-09 12:00Z is 07:00 in New York: reacts on the 9th, so the decision is the 8th's close
		expect(d[0]?.asOf).toBe("2024-01-08");
		expect(d[0]?.start).toBe("before");
	});
});

describe("dedupeSessions", () => {
	it("treats sessions under 5 days apart as one announcement", () => {
		const r = dedupeSessions([
			{ session: "2024-02-22", source: "fmp" },
			{ session: "2024-02-21", source: "sec" },
			{ session: "2024-05-22", source: "event" },
		]);
		expect(r.map((x) => x.session)).toEqual(["2024-02-21", "2024-05-22"]);
	});
});

import { type Prediction, PredictionSchema } from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import {
	barsFromReturns,
	gaussian,
	pathThrough,
	prng,
	weekdays,
} from "./__fixtures__/synthetic";
import { addCalendarDays } from "./dates";
import { baselineHitRate, publisherStats, scorePrediction } from "./scoring";

// 400 weekdays from 2022-01-03; the prediction is published on day 300.
const dates = weekdays("2022-01-03", 400);
const P = 300;
const pub = dates[P] as string;

/** market drift `mkt(i)`, stock = beta·market + noise + extra(i) */
const scenario = (opts: {
	mkt?: (i: number) => number;
	extra?: (i: number) => number;
	beta?: number;
	noise?: number;
	seed?: number;
}) => {
	const g = gaussian(prng(opts.seed ?? 1));
	const rm = dates.map((_, i) =>
		i === 0 ? 0 : 0.01 * g() + (opts.mkt?.(i) ?? 0),
	);
	const rs = dates.map((_, i) =>
		i === 0
			? 0
			: (opts.beta ?? 1.2) * (rm[i] as number) +
				(opts.noise ?? 0.01) * g() +
				(opts.extra?.(i) ?? 0),
	);
	return {
		market: barsFromReturns(dates, rm, { start: 400 }),
		stock: barsFromReturns(dates, rs),
	};
};

const prediction = (over: Partial<Prediction> = {}): Prediction => ({
	id: "pr_1",
	ticker: "NVDA",
	source: {
		url: "https://example.com/a",
		publisher: "Example",
		publishedAt: `${pub}T10:00:00-05:00`,
		title: "NVDA to rise",
		kind: "other",
	},
	claim: { en: "NVDA will rise", fr: "NVDA va monter" },
	quote: "we expect shares to rise",
	direction: "up",
	horizonDays: 28,
	confidence: 0.7,
	verdict: "pending",
	...over,
});

const postPub = (i: number) => (i > P ? 1 : 0);
const target = addCalendarDays(pub, 28);
const asOf = "2030-01-01";

describe("scorePrediction: verdicts", () => {
	it("pending before the horizon is reached", () => {
		const s = scenario({});
		const r = scorePrediction(
			prediction(),
			s.stock,
			s.market,
			addCalendarDays(target, -1),
		);
		expect(r.verdict).toBe("pending");
		expect(r.outcome).toBeUndefined();
	});
	it("pending when the horizon passed but prices do not reach it yet", () => {
		const s = scenario({});
		const r = scorePrediction(
			prediction(),
			s.stock.slice(0, P + 5),
			s.market,
			asOf,
		);
		expect(r.verdict).toBe("pending");
	});
	it("re-scoring a stale outcome back to pending drops it", () => {
		const s = scenario({});
		const stale = prediction({
			outcome: {
				measuredAt: pub,
				actual: 1,
				changePct: 0,
				abnormalPct: 0,
				baselineHitRate: 0.5,
			},
		});
		expect(
			scorePrediction(stale, s.stock, s.market, pub).outcome,
		).toBeUndefined();
	});
	it("unscorable without a direction or a target", () => {
		const s = scenario({});
		expect(
			scorePrediction(
				prediction({ direction: "neutral" }),
				s.stock,
				s.market,
				asOf,
			).verdict,
		).toBe("unscorable");
		const other = prediction({
			direction: "neutral",
			target: { metric: "other", value: 3 },
		});
		expect(scorePrediction(other, s.stock, s.market, asOf).verdict).toBe(
			"unscorable",
		);
	});
	it("unscorable when published before the price history starts", () => {
		const s = scenario({});
		const p = prediction({
			source: { ...prediction().source, publishedAt: "2021-06-01T10:00:00Z" },
		});
		expect(scorePrediction(p, s.stock, s.market, asOf).verdict).toBe(
			"unscorable",
		);
	});
	it("direction right: strong abnormal rise", () => {
		const s = scenario({ extra: (i) => 0.01 * postPub(i) });
		const r = scorePrediction(prediction(), s.stock, s.market, asOf);
		expect(r.verdict).toBe("right");
		expect(r.outcome?.abnormalPct).toBeGreaterThan(0.1);
		expect(PredictionSchema.parse(r)).toEqual(r);
	});
	it("direction right for a down call", () => {
		const s = scenario({ extra: (i) => -0.01 * postPub(i) });
		expect(
			scorePrediction(
				prediction({ direction: "down" }),
				s.stock,
				s.market,
				asOf,
			).verdict,
		).toBe("right");
	});
	it("partly: the stock rose, but only with the market", () => {
		const s = scenario({ mkt: (i) => 0.01 * postPub(i), noise: 0.002 });
		const r = scorePrediction(prediction(), s.stock, s.market, asOf);
		expect(r.outcome?.changePct).toBeGreaterThan(0.1);
		expect(Math.abs(r.outcome?.abnormalPct as number)).toBeLessThan(0.02);
		expect(r.verdict).toBe("partly");
	});
	it("wrong: the stock fell", () => {
		const s = scenario({ extra: (i) => -0.01 * postPub(i) });
		const r = scorePrediction(prediction(), s.stock, s.market, asOf);
		expect(r.outcome?.changePct).toBeLessThan(0);
		expect(r.verdict).toBe("wrong");
	});
	it('a target metric "other" with a direction is scored on direction', () => {
		const s = scenario({ extra: (i) => 0.01 * postPub(i) });
		const p = prediction({ target: { metric: "other", value: 1 } });
		expect(scorePrediction(p, s.stock, s.market, asOf).verdict).toBe("right");
	});
});

describe("scorePrediction: timing and look-ahead", () => {
	const s = scenario({ seed: 4 });
	const px = (i: number) => s.stock[i]?.adjClose as number;

	it("measures at the first trading day on/after publication + horizon", () => {
		const r = scorePrediction(prediction(), s.stock, s.market, asOf);
		expect(r.outcome?.measuredAt).toBe(dates.find((d) => d >= target));
	});
	it("a horizon landing on a weekend is measured on Monday", () => {
		// pub is a weekday; pick the horizon that lands on the next Saturday
		let h = 1;
		while (new Date(`${addCalendarDays(pub, h)}T12:00:00Z`).getUTCDay() !== 6)
			h++;
		const r = scorePrediction(
			prediction({ horizonDays: h }),
			s.stock,
			s.market,
			asOf,
		);
		expect(r.outcome?.measuredAt).toBe(addCalendarDays(pub, h + 2));
	});
	it("published during the session: compares from the previous close", () => {
		const r = scorePrediction(prediction(), s.stock, s.market, asOf);
		const m = dates.indexOf(r.outcome?.measuredAt as string);
		expect(r.outcome?.changePct).toBeCloseTo(px(m) / px(P - 1) - 1, 12);
	});
	it("published after the close: compares from that day’s close", () => {
		const p = prediction({
			source: { ...prediction().source, publishedAt: `${pub}T17:30:00-05:00` },
		});
		const r = scorePrediction(p, s.stock, s.market, asOf);
		const m = dates.indexOf(r.outcome?.measuredAt as string);
		expect(r.outcome?.changePct).toBeCloseTo(px(m) / px(P) - 1, 12);
	});
	it("published before the open: compares from the previous close", () => {
		const p = prediction({
			source: { ...prediction().source, publishedAt: `${pub}T07:00:00-05:00` },
		});
		const r = scorePrediction(p, s.stock, s.market, asOf);
		const m = dates.indexOf(r.outcome?.measuredAt as string);
		expect(r.outcome?.changePct).toBeCloseTo(px(m) / px(P - 1) - 1, 12);
	});
	it("ignores prices after asOf", () => {
		// asOf is the target day itself when it is a weekday → measured that day
		let h = 28;
		while (new Date(`${addCalendarDays(pub, h)}T12:00:00Z`).getUTCDay() !== 6)
			h++;
		const sat = addCalendarDays(pub, h);
		// horizon lands on Saturday, asOf Saturday: Monday is in the data but in the future → pending
		expect(
			scorePrediction(prediction({ horizonDays: h }), s.stock, s.market, sat)
				.verdict,
		).toBe("pending");
		expect(
			scorePrediction(
				prediction({ horizonDays: h }),
				s.stock,
				s.market,
				addCalendarDays(sat, 2),
			).verdict,
		).not.toBe("pending");
	});
	it("the baseline only uses prices before publication", () => {
		const late = s.stock.map((b, i) =>
			i >= P ? { ...b, adjClose: b.adjClose * (1 + (i - P) * 0.05) } : b,
		);
		const a = scorePrediction(prediction(), s.stock, s.market, asOf).outcome
			?.baselineHitRate;
		const b = scorePrediction(prediction(), late, s.market, asOf).outcome
			?.baselineHitRate;
		expect(a).toBe(b);
	});
});

describe("scorePrediction: price targets", () => {
	const flatThen = (end: number) =>
		pathThrough(dates, [
			[0, 100],
			[P, 100],
			[399, end],
		]);
	const market = pathThrough(dates, [
		[0, 400],
		[399, 400],
	]);
	const pt = (value: number, direction: Prediction["direction"] = "up") =>
		prediction({
			direction,
			horizonDays: 120,
			target: { metric: "price", value, currency: "USD" },
		});

	it("right within ±5% of the target", () => {
		const stock = flatThen(130);
		const r = scorePrediction(pt(125), stock, market, asOf);
		expect(r.verdict).toBe("right");
		expect(r.outcome?.actual).toBeGreaterThan(118.75);
	});
	it("partly when the direction was right but the target missed", () => {
		expect(scorePrediction(pt(200), flatThen(130), market, asOf).verdict).toBe(
			"partly",
		);
	});
	it("wrong when both missed", () => {
		expect(scorePrediction(pt(200), flatThen(80), market, asOf).verdict).toBe(
			"wrong",
		);
	});
	it("a neutral claim with a target infers the direction from the target", () => {
		expect(
			scorePrediction(pt(200, "neutral"), flatThen(130), market, asOf).verdict,
		).toBe("partly");
		expect(
			scorePrediction(pt(60, "neutral"), flatThen(130), market, asOf).verdict,
		).toBe("wrong");
	});
	it("compares in pre-split units across a 10:1 split", () => {
		// pre-split raw ~1000, post-split raw ~110; target 1100 in pre-split terms
		const adj = flatThen(110).map((b) => ({ ...b, adjClose: b.adjClose }));
		const split = P + 20;
		const stock = adj.map((b, i) => {
			const raw = i < split ? b.adjClose * 10 : b.adjClose;
			return { ...b, open: raw, close: raw };
		});
		const r = scorePrediction(pt(1100), stock, market, asOf);
		expect(r.verdict).toBe("right");
		expect(r.outcome?.actual).toBeGreaterThan(1000);
	});
});

describe("scorePrediction: eps / revenue", () => {
	const s = scenario({});
	const eps = (value: number, direction: Prediction["direction"] = "up") =>
		prediction({ direction, target: { metric: "eps", value } });

	it("right within ±5% of the actual", () => {
		const r = scorePrediction(eps(1.0), s.stock, s.market, asOf, { eps: 1.03 });
		expect(r.verdict).toBe("right");
		expect(r.outcome?.actual).toBe(1.03);
	});
	it("partly when it missed the number but called the beat", () => {
		expect(
			scorePrediction(eps(1.5), s.stock, s.market, asOf, {
				eps: 1.2,
				epsExpected: 1.1,
			}).verdict,
		).toBe("partly");
	});
	it("wrong otherwise", () => {
		expect(
			scorePrediction(eps(1.5), s.stock, s.market, asOf, {
				eps: 1.0,
				epsExpected: 1.1,
			}).verdict,
		).toBe("wrong");
		expect(
			scorePrediction(eps(1.5), s.stock, s.market, asOf, { eps: 1.2 }).verdict,
		).toBe("wrong");
	});
	it("revenue uses the revenue actual", () => {
		const p = prediction({ target: { metric: "revenue", value: 30e9 } });
		expect(
			scorePrediction(p, s.stock, s.market, asOf, { revenue: 30.5e9 }).verdict,
		).toBe("right");
	});
	it("pending before the horizon, unscorable after it without actuals", () => {
		expect(
			scorePrediction(eps(1), s.stock, s.market, pub, { eps: 1 }).verdict,
		).toBe("pending");
		expect(scorePrediction(eps(1), s.stock, s.market, asOf).verdict).toBe(
			"unscorable",
		);
	});
	it("still scores without price data", () => {
		const r = scorePrediction(eps(1), [], [], asOf, { eps: 1 });
		expect(r.verdict).toBe("right");
		expect(PredictionSchema.safeParse(r).success).toBe(true);
	});
});

describe("baselineHitRate", () => {
	const up = pathThrough(dates, [
		[0, 100],
		[399, 200],
	]);
	it('a steady uptrend: "up" is right almost always (> 0.5)', () => {
		expect(baselineHitRate(up, "up", 30)).toBe(1);
		expect(baselineHitRate(up, "down", 30)).toBe(0);
	});
	it("a noisy uptrend is still above 0.5", () => {
		const g = gaussian(prng(8));
		const rs = dates.map(() => 0.002 + 0.01 * g());
		const b = baselineHitRate(barsFromReturns(dates, rs), "up", 30);
		expect(b).toBeGreaterThan(0.5);
		expect(b).toBeLessThan(1);
	});
	it("counts every window (overlapping) of the horizon", () => {
		// 4 bars: up, down, up → windows of 1 calendar day are the 3 daily moves
		const d = ["2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05"];
		const bars = barsFromReturns(d, [0, 0.01, -0.01, 0.01]);
		expect(baselineHitRate(bars, "up", 1)).toBeCloseTo(2 / 3, 12);
		expect(baselineHitRate(bars, "down", 1)).toBeCloseTo(1 / 3, 12);
	});
	it("neutral counts windows that stayed within ±5%", () => {
		const flat = pathThrough(dates, [
			[0, 100],
			[399, 101],
		]);
		expect(baselineHitRate(flat, "neutral", 30)).toBe(1);
	});
	it("0.5 when no window fits", () => {
		expect(baselineHitRate(up.slice(0, 5), "up", 365)).toBe(0.5);
		expect(baselineHitRate([], "up", 5)).toBe(0.5);
	});
});

describe("publisherStats", () => {
	const p = (
		id: string,
		publisher: string,
		verdict: Prediction["verdict"],
		baseline = 0.6,
	) =>
		prediction({
			id,
			verdict,
			source: { ...prediction().source, publisher },
			outcome: {
				measuredAt: pub,
				actual: 1,
				changePct: 0,
				abnormalPct: 0,
				baselineHitRate: baseline,
			},
		});

	it("hit rate vs baseline per publisher", () => {
		const stats = publisherStats([
			p("1", "A", "right"),
			p("2", "A", "right"),
			p("3", "A", "partly"),
			p("4", "A", "wrong"),
			p("5", "B", "wrong", 0.4),
			p("6", "B", "pending"),
			p("7", "B", "unscorable"),
		]);
		expect(stats).toHaveLength(2);
		const [a, b] = stats;
		expect(a).toMatchObject({
			publisher: "A",
			n: 4,
			right: 2,
			partly: 1,
			wrong: 1,
		});
		expect(a?.hitRate).toBeCloseTo(2.5 / 4, 12);
		expect(a?.baseline).toBeCloseTo(0.6, 12);
		expect(a?.edge).toBeCloseTo(2.5 / 4 - 0.6, 12);
		expect(b).toMatchObject({
			publisher: "B",
			n: 1,
			hitRate: 0,
			baseline: 0.4,
		});
	});
	it("a prediction counts once per publisher", () => {
		const stats = publisherStats([
			p("1", "A", "right"),
			p("1", "A", "right"),
			p("1", "B", "wrong"),
		]);
		expect(stats.map((s) => [s.publisher, s.n])).toEqual([
			["A", 1],
			["B", 1],
		]);
	});
	it("empty in, empty out", () => {
		expect(publisherStats([])).toEqual([]);
	});
});

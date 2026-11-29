import { describe, expect, it } from "vitest";
import {
	barsFromReturns,
	syntheticPair,
	weekdays,
} from "./__fixtures__/synthetic";
import { createScorer, sessionBaseline } from "./signalScore";

describe("createScorer", () => {
	const pair = syntheticPair({ seed: 3, n: 400, noiseSigma: 0.01, shocks: {} });
	const dates = pair.dates;
	// plant a +1%/day abnormal run after session 300
	const rs = pair.rs.map((r, i) => (i > 300 && i <= 320 ? r + 0.01 : r));
	const stock = barsFromReturns(dates, rs);
	const scorer = createScorer(stock, pair.market);
	const asOf = dates[300] as string;
	const last = dates[dates.length - 1] as string;

	it("calls a planted drift right and its opposite wrong", () => {
		const up = scorer.score(asOf, 20, "up", last);
		const down = scorer.score(asOf, 20, "down", last);
		if (typeof up === "string" || typeof down === "string")
			throw new Error("scored");
		expect(up.verdict).toBe("right");
		expect(up.abnormal).toBeGreaterThan(0.15);
		expect(up.endDate).toBe(dates[320]);
		expect(up.mfe).toBeGreaterThan(0);
		expect(down.verdict).toBe("wrong");
		expect(down.mae).toBeLessThan(0);
	});

	it("is pending until the horizon has passed, and never reads past `until`", () => {
		expect(scorer.score(asOf, 20, "up", dates[310] as string)).toBe("pending");
		expect(scorer.score(dates[395] as string, 20, "up", last)).toBe("pending");
	});

	it("does not score neutral calls", () => {
		expect(scorer.score(asOf, 5, "neutral", last)).toBe("unscorable");
	});
});

describe("sessionBaseline", () => {
	it("is the share of past windows that went the same way", () => {
		const dates = weekdays("2024-01-02", 11);
		const bars = barsFromReturns(
			dates,
			[0, 0.01, 0.01, 0.01, 0.01, 0.01, -0.01, -0.01, -0.01, -0.01, -0.01],
		);
		// windows of 1 session ending at or before index 10: 5 up, 5 down
		expect(sessionBaseline(bars, 10, 1, "up")).toBe(0.5);
		expect(sessionBaseline(bars, 5, 1, "up")).toBe(1);
		expect(sessionBaseline(bars, 0, 1, "up")).toBe(0.5);
	});
});

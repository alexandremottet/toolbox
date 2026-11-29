import type { PriceBar } from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import { NVDA } from "./__fixtures__/fake";
import { type QualityInput, qualityReport } from "./quality";
import type { Article } from "./types";

const bars = (closes: number[], start = Date.UTC(2025, 10, 3)): PriceBar[] => {
	const out: PriceBar[] = [];
	let t = start;
	for (const c of closes) {
		while ([0, 6].includes(new Date(t).getUTCDay())) t += 86_400_000;
		const date = new Date(t).toISOString().slice(0, 10);
		out.push({
			date,
			open: c,
			high: c,
			low: c,
			close: c,
			adjClose: c,
			volume: 1000,
		});
		t += 86_400_000;
	}
	return out;
};

const article = (publishedAt: string, body?: string): Article => ({
	id: "ar_x",
	url: `https://x.example/${publishedAt}`,
	publisher: "x",
	publishedAt,
	title: "t",
	kind: "gdelt",
	snippet: "t",
	bodyStatus: body ? "ok" : "skipped",
	bodySource: body ? "publisher" : "snippet",
	duplicates: [],
	...(body ? { body } : {}),
});

const input = (over: Partial<QualityInput>): QualityInput => {
	const prices = bars([100, 101, 102, 103, 104, 105]);
	return {
		stock: NVDA,
		range: { from: "2025-11-03", to: "2025-11-10" },
		prices,
		market: prices,
		news: [],
		splits: [],
		needsWindows: false,
		...over,
	};
};

const now = new Date("2026-01-10T00:00:00Z");

describe("qualityReport", () => {
	it("passes clean data", () => {
		const q = qualityReport(input({}), now);
		expect(q.errors).toEqual([]);
		expect(q.stats.tradingDays).toBe(6);
	});

	it("flags a planted bad price", () => {
		const prices = bars([100, 101, 45, 102, 103, 104]);
		const q = qualityReport(input({ prices }), now);
		expect(q.warnings.some((w) => w.includes("-55.4% on 2025-11-05"))).toBe(
			true,
		);
	});

	it("makes a jump next to a split an error", () => {
		const prices = bars([100, 101, 10.2, 10.3, 10.4, 10.5]);
		const q = qualityReport(
			input({
				prices,
				splits: [
					{ symbol: "NVDA", date: "2025-11-05", numerator: 10, denominator: 1 },
				],
			}),
			now,
		);
		expect(q.errors.some((e) => e.includes("unadjusted"))).toBe(true);
	});

	it("errors on adjClose <= 0, duplicated dates and no prices", () => {
		const prices = bars([100, 0, 101]);
		const dup = [...bars([100, 101]), ...bars([100])];
		expect(qualityReport(input({ prices }), now).errors[0]).toContain(
			"adjClose <= 0 on 2025-11-04",
		);
		expect(qualityReport(input({ prices: dup }), now).errors[0]).toContain(
			"duplicated dates 2025-11-03",
		);
		expect(qualityReport(input({ prices: [] }), now).errors[0]).toContain(
			"no price data",
		);
	});

	it("reports missing trading days against the benchmark calendar", () => {
		const market = bars([1, 2, 3, 4, 5, 6]);
		const prices = market.filter((_, i) => i !== 3);
		const q = qualityReport(input({ prices, market }), now);
		expect(q.stats.missingDays).toBe(1);
		expect(
			q.warnings.some((w) => w.includes("1 missing trading days: 2025-11-06")),
		).toBe(true);
	});

	it("flags future and pre-listing news and measures body share", () => {
		const news = [
			article("2026-02-01T00:00:00Z"),
			article("1985-01-01T00:00:00Z"),
			article("2025-11-04T00:00:00Z", "text"),
		];
		const q = qualityReport(input({ news }), now);
		expect(q.warnings.some((w) => w.includes("in the future"))).toBe(true);
		expect(q.warnings.some((w) => w.includes("before NVDA existed"))).toBe(
			true,
		);
		expect(q.stats.bodyShare).toBeCloseTo(1 / 3);
	});
});

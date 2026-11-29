import type { PriceBar } from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import { weekdays } from "./__fixtures__/synthetic";
import {
	isDistributionDay,
	marketRegime,
	regimeAt,
	regimeSpans,
	riskLevel,
} from "./regime";

const bar = (date: string, close: number, volume: number): PriceBar => ({
	date,
	open: close,
	high: close,
	low: close,
	close,
	adjClose: close,
	volume,
});

describe("distribution days", () => {
	it("needs a 0.2% drop on higher volume", () => {
		const prev = bar("2024-01-02", 100, 100);
		expect(isDistributionDay(bar("2024-01-03", 99.8, 101), prev)).toBe(true);
		expect(isDistributionDay(bar("2024-01-03", 99.9, 101), prev)).toBe(false);
		expect(isDistributionDay(bar("2024-01-03", 99, 99), prev)).toBe(false);
	});

	it("classifies risk with the IBD tiers", () => {
		expect(riskLevel(0, 1, 2, false)).toBe("normal");
		expect(riskLevel(0, 2, 3, false)).toBe("caution");
		expect(riskLevel(2, 2, 3, false)).toBe("high");
		expect(riskLevel(0, 2, 5, true)).toBe("severe");
		expect(riskLevel(0, 4, 4, false)).toBe("severe");
	});

	it("counts, expires after 25 sessions, and drops a DD after a 5% rally", () => {
		const dates = weekdays("2024-01-02", 80);
		// 4 DDs in the first 8 sessions, then flat, then a 6% rally at session 60
		const closes: number[] = [];
		const volumes: number[] = [];
		let px = 100;
		for (let i = 0; i < 80; i++) {
			if (i > 0 && i <= 8 && i % 2 === 0) px *= 0.99;
			if (i === 60) px *= 1.06;
			closes.push(px);
			volumes.push(i % 2 === 0 ? 2000 : 1000);
		}
		const days = marketRegime(
			dates.map((d, i) => bar(d, closes[i] as number, volumes[i] as number)),
		);
		const at = (i: number) => days[i - 1];
		expect(at(8)?.d25).toBe(4);
		expect(at(8)?.regime).toBe("severe");
		expect(at(30)?.d25).toBe(2);
		expect(at(40)?.d25).toBe(0);
		expect(regimeAt(days, dates[8] as string)).toBe("severe");
		expect(regimeSpans(days)[0]?.regime).toBe("normal");
	});

	it("invalidates an active DD once the index closes 5% above it", () => {
		const dates = weekdays("2024-01-02", 6);
		const bars = [
			bar(dates[0] as string, 100, 1),
			bar(dates[1] as string, 99, 2),
			bar(dates[2] as string, 104.5, 1),
		];
		const days = marketRegime(bars);
		expect(days[0]?.d25).toBe(1);
		expect(days[1]?.d25).toBe(0);
	});
});

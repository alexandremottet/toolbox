import { describe, expect, it } from "vitest";
import { nvdaSplit } from "./__fixtures__/nvdaSplit";
import { barsFromReturns, weekdays } from "./__fixtures__/synthetic";
import {
	alignSeries,
	dailyReturns,
	normalizeSeries,
	windowReturn,
} from "./returns";

const dates = weekdays("2024-01-01", 6);
const bars = barsFromReturns(dates, [0, 0.01, -0.02, 0.03, 0, 0.05]);

describe("dailyReturns", () => {
	it("uses adjClose and keys by the later date", () => {
		const r = dailyReturns(bars);
		expect(r.size).toBe(5);
		expect(r.has(dates[0] as string)).toBe(false);
		expect(r.get(dates[1] as string)).toBeCloseTo(0.01, 12);
		expect(r.get(dates[2] as string)).toBeCloseTo(-0.02, 12);
	});
	it("is order-independent and drops duplicate dates", () => {
		const shuffled = [
			bars[3],
			bars[0],
			bars[5],
			bars[1],
			bars[4],
			bars[2],
			bars[2],
		].filter((b) => b !== undefined);
		expect([...dailyReturns(shuffled)]).toEqual([...dailyReturns(bars)]);
	});
	it("skips non-positive prices instead of producing Infinity", () => {
		const broken = bars.map((b, i) => (i === 2 ? { ...b, adjClose: 0 } : b));
		const r = dailyReturns(broken);
		expect(r.has(dates[2] as string)).toBe(false);
		expect(r.has(dates[3] as string)).toBe(false);
		for (const v of r.values()) expect(Number.isFinite(v)).toBe(true);
	});
	it("has no fake -90% day around the NVDA 10:1 split", () => {
		const r = dailyReturns(nvdaSplit);
		const split = r.get("2024-06-10") as number;
		expect(Math.abs(split)).toBeLessThan(0.02);
		for (const v of r.values()) expect(Math.abs(v)).toBeLessThan(0.06);
		// the raw close would show the fake crash
		const raw =
			(nvdaSplit[5]?.close as number) / (nvdaSplit[4]?.close as number) - 1;
		expect(raw).toBeLessThan(-0.89);
	});
});

describe("windowReturn", () => {
	it("d1 is the return on the session day", () => {
		expect(windowReturn(bars, dates[1] as string, 1)).toBeCloseTo(0.01, 12);
	});
	it("compounds over several sessions", () => {
		expect(windowReturn(bars, dates[1] as string, 3)).toBeCloseTo(
			1.01 * 0.98 * 1.03 - 1,
			12,
		);
	});
	it("uses what is available when the window runs past the data", () => {
		expect(windowReturn(bars, dates[4] as string, 20)).toBeCloseTo(
			1.05 - 1,
			12,
		);
	});
	it("starts at the next trading day when `from` is not one", () => {
		// 2024-01-06 is a Saturday → Monday 2024-01-08 = dates[5]
		expect(windowReturn(bars, "2024-01-06", 1)).toBeCloseTo(0.05, 12);
	});
	it("is 0 for an empty window", () => {
		expect(windowReturn(bars, dates[2] as string, 0)).toBe(0);
	});
	it("throws without a previous close or a session", () => {
		expect(() => windowReturn(bars, dates[0] as string, 1)).toThrow(RangeError);
		expect(() => windowReturn(bars, "2030-01-01", 1)).toThrow(RangeError);
	});
	it("spans the NVDA split without distortion", () => {
		expect(windowReturn(nvdaSplit, "2024-06-07", 2)).toBeCloseTo(
			121.78 / 120.98 - 1,
			10,
		);
	});
});

describe("alignSeries", () => {
	it("inner-joins on date, ascending", () => {
		const a = new Map([
			["2024-01-03", 0.1],
			["2024-01-02", 0.2],
			["2024-01-04", 0.3],
		]);
		const b = new Map([
			["2024-01-04", -0.3],
			["2024-01-02", -0.2],
			["2024-01-05", -0.5],
		]);
		expect(alignSeries(a, b)).toEqual([
			["2024-01-02", 0.2, -0.2],
			["2024-01-04", 0.3, -0.3],
		]);
	});
	it("is empty when nothing overlaps", () => {
		expect(alignSeries(new Map([["a", 1]]), new Map([["b", 1]]))).toEqual([]);
	});
});

describe("normalizeSeries", () => {
	it("is cumulative return from the base", () => {
		const n = normalizeSeries(bars, dates[2]);
		expect(n[0]).toEqual({ date: dates[2], value: 0 });
		expect(n[1]?.value).toBeCloseTo(0.03, 12);
		expect(n).toHaveLength(4);
	});
	it("defaults to the first bar and handles empty input", () => {
		expect(normalizeSeries(bars)[0]?.value).toBe(0);
		expect(normalizeSeries([])).toEqual([]);
	});
});

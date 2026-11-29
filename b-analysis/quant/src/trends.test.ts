import { describe, expect, it } from "vitest";
import { nvdaSplit } from "./__fixtures__/nvdaSplit";
import {
	gaussian,
	pathThrough,
	prng,
	weekdays,
} from "./__fixtures__/synthetic";
import { segmentTrends, zigzagPivots } from "./trends";

const dates = weekdays("2023-01-02", 161);

describe("zigzagPivots", () => {
	it("finds the turning points", () => {
		expect(zigzagPivots([100, 110, 120, 105, 100, 95, 115, 130], 0.08)).toEqual(
			[0, 2, 5, 7],
		);
	});
	it("starts at the low before the first confirmed move", () => {
		expect(zigzagPivots([100, 98, 96, 110, 120], 0.08)).toEqual([2, 4]);
	});
	it("handles a down start", () => {
		expect(zigzagPivots([100, 104, 90, 80, 95], 0.08)).toEqual([1, 3, 4]);
	});
	it("no pivots without a big enough move", () => {
		expect(zigzagPivots([100, 101, 99, 102, 100], 0.08)).toEqual([]);
		expect(zigzagPivots([100], 0.08)).toEqual([]);
	});
});

describe("segmentTrends", () => {
	it("an up-down-up series gives 3 segments with the right dates", () => {
		const bars = pathThrough(dates, [
			[0, 100],
			[50, 150],
			[100, 110],
			[160, 170],
		]);
		const segs = segmentTrends(bars);
		expect(segs.map((s) => [s.direction, s.start, s.end])).toEqual([
			["up", dates[0], dates[50]],
			["down", dates[50], dates[100]],
			["up", dates[100], dates[160]],
		]);
		expect(segs[0]?.changePct).toBeCloseTo(0.5, 10);
		expect(segs[1]?.changePct).toBeCloseTo(110 / 150 - 1, 10);
		expect(segs[2]?.days).toBe(60);
		expect(segs.every((s) => s.maxDrawdownPct < 1e-9)).toBe(true);
	});
	it("still finds the turns with noise", () => {
		const g = gaussian(prng(3));
		const bars = pathThrough(dates, [
			[0, 100],
			[50, 150],
			[100, 110],
			[160, 170],
		]).map((b) => {
			const px = b.adjClose * (1 + 0.004 * g());
			return { ...b, close: px, adjClose: px };
		});
		const segs = segmentTrends(bars);
		expect(segs.map((s) => s.direction)).toEqual(["up", "down", "up"]);
		const near = (d: string | undefined, i: number) =>
			Math.abs(dates.indexOf(d as string) - i) <= 3;
		expect(near(segs[0]?.end, 50)).toBe(true);
		expect(near(segs[1]?.end, 100)).toBe(true);
		expect(segs[0]?.maxDrawdownPct).toBeGreaterThan(0);
	});
	it("a small pullback inside an uptrend does not split it", () => {
		const bars = pathThrough(dates, [
			[0, 100],
			[60, 140],
			[65, 135],
			[160, 200],
		]);
		const segs = segmentTrends(bars);
		expect(segs).toHaveLength(1);
		expect(segs[0]).toMatchObject({
			direction: "up",
			start: dates[0],
			end: dates[160],
		});
		expect(segs[0]?.maxDrawdownPct).toBeCloseTo(5 / 140, 10);
	});
	it("a short 10% reversal (below minChange) is absorbed into the trend", () => {
		const bars = pathThrough(dates, [
			[0, 100],
			[60, 150],
			[66, 135],
			[160, 200],
		]);
		const segs = segmentTrends(bars);
		expect(segs).toHaveLength(1);
		expect(segs[0]?.maxDrawdownPct).toBeCloseTo(0.1, 10);
	});
	it("a real reversal starts a new segment", () => {
		const bars = pathThrough(dates, [
			[0, 100],
			[60, 150],
			[100, 120],
			[160, 190],
		]);
		expect(segmentTrends(bars).map((s) => s.direction)).toEqual([
			"up",
			"down",
			"up",
		]);
	});
	it("drops trends that are too short or too small", () => {
		const short = pathThrough(dates, [
			[0, 100],
			[10, 130],
			[20, 100],
			[160, 101],
		]);
		expect(segmentTrends(short)).toEqual([]);
		const small = pathThrough(dates, [
			[0, 100],
			[80, 110],
			[160, 100],
		]);
		expect(segmentTrends(small)).toEqual([]);
		expect(
			segmentTrends(small, { minChange: 0.05, reversal: 0.05 }),
		).toHaveLength(2);
	});
	it("a down trend that is still running ends at its low so far", () => {
		const bars = pathThrough(dates, [
			[0, 100],
			[40, 140],
			[160, 70],
		]);
		const segs = segmentTrends(bars);
		expect(segs.map((s) => [s.direction, s.start, s.end])).toEqual([
			["up", dates[0], dates[40]],
			["down", dates[40], dates[160]],
		]);
		expect(segs[1]?.changePct).toBeCloseTo(-0.5, 10);
	});
	it("a split does not create a fake down trend (adjClose)", () => {
		const segs = segmentTrends(nvdaSplit, { minDays: 1, minChange: 0.05 });
		expect(segs.every((s) => s.direction === "up")).toBe(true);
	});
	it("handles empty and flat input", () => {
		expect(segmentTrends([])).toEqual([]);
		expect(
			segmentTrends(
				pathThrough(dates, [
					[0, 100],
					[160, 100],
				]),
			),
		).toEqual([]);
	});
});

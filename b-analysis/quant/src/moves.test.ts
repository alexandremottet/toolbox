import { describe, expect, it } from "vitest";
import { nvdaSplit } from "./__fixtures__/nvdaSplit";
import { syntheticPair } from "./__fixtures__/synthetic";
import { adjustedGap, detectMoves } from "./moves";

describe("detectMoves", () => {
	// seed 9 has no natural |z| > 3 day, so the planted one is the only real move
	const base = { seed: 9, n: 500, beta: 1.2, noiseSigma: 0.01 };
	const plain = syntheticPair(base);
	const day = plain.dates[400] as string;
	const planted = syntheticPair({ ...base, shocks: { [day]: 0.04 } });

	it("finds a planted ~4σ day", () => {
		const moves = detectMoves(planted.stock, planted.market);
		const m = moves.find((x) => x.date === day);
		expect(m).toBeDefined();
		expect(m?.zScore).toBeGreaterThan(3.5);
		expect(m?.ar).toBeGreaterThan(0.03);
		expect(m?.fallback).toBe(false);
	});
	it("ignores ordinary days", () => {
		const moves = detectMoves(planted.stock, planted.market);
		expect(moves.map((m) => m.date)).toEqual([day]);
		expect(detectMoves(plain.stock, plain.market)).toEqual([]);
	});
	it("a pure market move is not a stock move", () => {
		const marketShock = syntheticPair({ ...base, noiseSigma: 0.002 });
		const crash = marketShock.dates[420] as string;
		const both = (bars: typeof marketShock.market, k: number) =>
			bars.map((b, i) =>
				i >= 420 ? { ...b, adjClose: b.adjClose * k, close: b.close * k } : b,
			);
		// market -8%, stock -9.6% (beta 1.2): no abnormal return
		const moves = detectMoves(
			both(marketShock.stock, 0.904),
			both(marketShock.market, 0.92),
		);
		expect(moves.find((m) => m.date === crash)).toBeUndefined();
	});
	it("detects negative moves too", () => {
		const neg = syntheticPair({ ...base, shocks: { [day]: -0.06 } });
		const m = detectMoves(neg.stock, neg.market).find((x) => x.date === day);
		expect(m?.zScore).toBeLessThan(-4);
	});
	it("calibration: with no thresholds about 5% of days have |z| >= 2", () => {
		const moves = detectMoves(plain.stock, plain.market, { minAbsAr: 0 });
		const scanned = 500 - 72;
		expect(moves.length / scanned).toBeGreaterThan(0.02);
		expect(moves.length / scanned).toBeLessThan(0.09);
	});
	it("minAbsAr filters small but significant moves of quiet stocks", () => {
		const quiet = syntheticPair({
			...base,
			noiseSigma: 0.003,
			shocks: { [day]: 0.02 },
		});
		expect(
			detectMoves(quiet.stock, quiet.market).find((m) => m.date === day),
		).toBeUndefined();
		expect(
			detectMoves(quiet.stock, quiet.market, { minAbsAr: 0.01 }).find(
				(m) => m.date === day,
			),
		).toBeDefined();
	});
	it("restricts the scan to [from, to]", () => {
		expect(
			detectMoves(planted.stock, planted.market, { from: plain.dates[401] }),
		).toEqual([]);
		expect(
			detectMoves(planted.stock, planted.market, { to: plain.dates[399] }),
		).toEqual([]);
		expect(
			detectMoves(planted.stock, planted.market, { from: day, to: day }).map(
				(m) => m.date,
			),
		).toEqual([day]);
	});
	it("skips the early days without enough history", () => {
		const early = syntheticPair({
			...base,
			shocks: { [plain.dates[20] as string]: 0.2 },
		});
		expect(
			detectMoves(early.stock, early.market).find(
				(m) => m.date === plain.dates[20],
			),
		).toBe(undefined);
		expect(
			detectMoves(early.stock, early.market, { minObs: 5 }).find(
				(m) => m.date === plain.dates[20],
			)?.fallback,
		).toBe(true);
	});
	it("reports volume ratio and gaps", () => {
		const stock = planted.stock.map((b, i) =>
			i === 400
				? {
						...b,
						volume: 4_000_000,
						open: (planted.stock[399]?.close as number) * 1.04,
					}
				: b,
		);
		const m = detectMoves(stock, planted.market).find((x) => x.date === day);
		expect(m?.volumeRatio).toBeCloseTo(4, 10);
		expect(m?.gap).toBe(true);
		expect(m?.gapPct).toBeCloseTo(0.04, 10);
	});
	it("includeGaps reports gap days with an ordinary close", () => {
		const g = 300;
		const stock = plain.stock.map((b, i) =>
			i === g
				? { ...b, open: (plain.stock[g - 1]?.close as number) * 0.95 }
				: b,
		);
		expect(
			detectMoves(stock, plain.market).find((m) => m.date === plain.dates[g]),
		).toBeUndefined();
		const m = detectMoves(stock, plain.market, { includeGaps: true }).find(
			(x) => x.date === plain.dates[g],
		);
		expect(m?.gap).toBe(true);
		expect(m?.gapPct).toBeCloseTo(-0.05, 10);
	});
	it("handles empty input", () => {
		expect(detectMoves([], [])).toEqual([]);
	});
});

describe("adjustedGap", () => {
	it("is split-safe on the NVDA 10:1 split day", () => {
		const [prev, day] = [nvdaSplit[4], nvdaSplit[5]];
		if (!prev || !day) throw new Error("fixture");
		const raw = day.open / prev.close - 1;
		expect(raw).toBeLessThan(-0.89);
		const g = adjustedGap(day, prev);
		expect(Math.abs(g)).toBeLessThan(0.01);
	});
	it("is 0 on bad data", () => {
		const b = {
			date: "2024-01-02",
			open: 0,
			high: 1,
			low: 1,
			close: 1,
			adjClose: 1,
			volume: 1,
		};
		expect(adjustedGap(b, b)).toBe(0);
	});
});

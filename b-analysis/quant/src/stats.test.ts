import { describe, expect, it } from "vitest";
import { gaussian, prng } from "./__fixtures__/synthetic";
import { neweyWestLags, olsHac, sma, wilson } from "./stats";

describe("wilson", () => {
	it("matches the textbook interval for 7 of 12", () => {
		const [lo, hi] = wilson(7, 12);
		expect(lo).toBeCloseTo(0.3195, 3);
		expect(hi).toBeCloseTo(0.8067, 3);
	});
	it("stays inside [0, 1] and is wide with no data", () => {
		expect(wilson(0, 0)).toEqual([0, 1]);
		const [lo, hi] = wilson(0, 5);
		expect(lo).toBe(0);
		expect(hi).toBeLessThan(0.5);
	});
});

describe("sma", () => {
	it("averages the window ending at i", () => {
		expect(sma([1, 2, 3, 4], 3, 2)).toBe(3.5);
		expect(sma([1, 2, 3, 4], 0, 2)).toBeUndefined();
	});
});

describe("olsHac", () => {
	it("recovers alpha and beta, with plain OLS errors when lags = 0", () => {
		const g = gaussian(prng(7));
		const xs = Array.from({ length: 2000 }, () => 0.01 * g());
		const ys = xs.map((x) => 0.001 + 1.5 * x + 0.005 * g());
		const r = olsHac(xs, ys, 0);
		expect(r?.beta).toBeCloseTo(1.5, 1);
		expect(r?.alpha).toBeCloseTo(0.001, 3);
		// White SE ≈ classic SE ≈ 0.005/√2000 under homoskedastic noise
		expect(r?.seAlpha).toBeCloseTo(0.005 / Math.sqrt(2000), 4);
		expect(r?.tAlpha).toBeGreaterThan(5);
		expect(r?.r2).toBeGreaterThan(0.8);
	});
	it("widens the error when residuals are autocorrelated", () => {
		const g = gaussian(prng(11));
		const xs = Array.from({ length: 1500 }, () => 0.01 * g());
		let u = 0;
		const ys = xs.map((x) => {
			u = 0.8 * u + 0.005 * g();
			return 0.5 * x + u;
		});
		const plain = olsHac(xs, ys, 0);
		const hac = olsHac(xs, ys);
		expect(hac?.lags).toBe(neweyWestLags(1500));
		expect((hac?.seAlpha ?? 0) / (plain?.seAlpha ?? 1)).toBeGreaterThan(1.8);
	});
	it("refuses tiny samples", () => {
		expect(olsHac([1, 2, 3], [1, 2, 3])).toBeUndefined();
	});
});

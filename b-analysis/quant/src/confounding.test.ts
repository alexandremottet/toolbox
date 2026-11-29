import { describe, expect, it } from "vitest";
import { weekdays } from "./__fixtures__/synthetic";
import { confounders, fomcDates } from "./confounding";
import { isWeekend } from "./dates";

const days = weekdays("2024-03-01", 40, ["2024-03-29"]);

describe("confounders", () => {
	const others = [
		{ id: "ev_cpi_like", sessionDate: "2024-03-12" },
		{ id: "ev_far", sessionDate: "2024-03-25" },
		{ id: "ev_before", sessionDate: "2024-03-08" },
	];
	it("finds other events and macro dates in the window", () => {
		const macro = [
			{ date: "2024-03-12", label: "CPI 2024-03-12" },
			...fomcDates,
		];
		expect(confounders("2024-03-13", [-1, 1], others, macro, days)).toEqual([
			"ev_cpi_like",
			"CPI 2024-03-12",
		]);
	});
	it("window bounds are inclusive trading-day offsets", () => {
		expect(confounders("2024-03-11", [-1, 0], others, [], days)).toEqual([
			"ev_before",
		]);
		expect(confounders("2024-03-11", [0, 1], others, [], days)).toEqual([
			"ev_cpi_like",
		]);
		expect(confounders("2024-03-11", [0, 0], others, [], days)).toEqual([]);
	});
	it("counts trading days from the price series (holidays skipped)", () => {
		// 2024-03-29 (Good Friday) is not a trading day: Thu 28 → Mon Apr 1 is one session
		const o = [{ id: "ev_mon", sessionDate: "2024-04-01" }];
		expect(confounders("2024-03-28", [0, 1], o, [], days)).toEqual(["ev_mon"]);
		expect(confounders("2024-03-28", [0, 1], o, [])).toEqual([]); // weekday fallback counts the Friday
	});
	it("falls back to Mon–Fri business days without a calendar", () => {
		const o = [{ id: "ev_mon", sessionDate: "2024-03-11" }];
		expect(confounders("2024-03-08", [0, 1], o, [])).toEqual(["ev_mon"]);
		expect(confounders("2024-03-08", [0, 0], o, [])).toEqual([]);
		expect(
			confounders(
				"2024-03-11",
				[-1, 0],
				[{ id: "ev_fri", sessionDate: "2024-03-08" }],
				[],
			),
		).toEqual(["ev_fri"]);
	});
	it("a weekend macro date confounds the next session", () => {
		// the emergency FOMC cut on Sunday 2020-03-15 → Monday 2020-03-16
		const d = weekdays("2020-03-02", 20);
		expect(confounders("2020-03-16", [0, 0], [], fomcDates, d)).toEqual([
			"FOMC 2020-03-15",
		]);
	});
	it("accepts a reversed window and dedupes", () => {
		const o = [
			{ id: "a", sessionDate: "2024-03-12" },
			{ id: "a", sessionDate: "2024-03-12" },
		];
		expect(confounders("2024-03-12", [1, -1], o, [], days)).toEqual(["a"]);
	});
	it("FOMC days are confounders on statement day", () => {
		expect(confounders("2024-03-20", [0, 0], [], fomcDates, days)).toEqual([
			"FOMC 2024-03-20",
		]);
		expect(confounders("2024-03-19", [0, 0], [], fomcDates, days)).toEqual([]);
	});
});

describe("fomcDates", () => {
	it("covers 2019–2026 with 8 scheduled meetings a year (plus 2020 emergency ones)", () => {
		const byYear = new Map<string, number>();
		for (const d of fomcDates)
			byYear.set(d.date.slice(0, 4), (byYear.get(d.date.slice(0, 4)) ?? 0) + 1);
		for (const y of ["2019", "2021", "2022", "2023", "2024", "2025", "2026"])
			expect(byYear.get(y)).toBe(8);
		expect(byYear.get("2020")).toBe(10);
	});
	it("is ascending, unique, and on weekdays except Sun 2020-03-15", () => {
		const ds = fomcDates.map((d) => d.date);
		expect([...ds].sort()).toEqual(ds);
		expect(new Set(ds).size).toBe(ds.length);
		expect(ds.filter(isWeekend)).toEqual(["2020-03-15"]);
	});
	it("contains well-known decisions", () => {
		const ds = new Set(fomcDates.map((d) => d.date));
		for (const d of [
			"2022-03-16",
			"2022-06-15",
			"2023-07-26",
			"2024-09-18",
			"2025-12-10",
		]) {
			expect(ds.has(d)).toBe(true);
		}
	});
});

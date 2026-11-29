import { describe, expect, it } from "vitest";
import {
	clipWindows,
	gdeltToIso,
	localDate,
	localToIso,
	mergeWindows,
	yearBefore,
} from "./dates";

describe("dates", () => {
	it("turns FMP Eastern timestamps into ISO with offset", () => {
		expect(localToIso("2025-11-13 17:47:13", "America/New_York")).toBe(
			"2025-11-13T17:47:13-05:00",
		);
		expect(localToIso("2023-05-24 16:20:00", "America/New_York")).toBe(
			"2023-05-24T16:20:00-04:00",
		);
		expect(localToIso("2023-05-24", "Europe/Amsterdam")).toBe(
			"2023-05-24T00:00:00+02:00",
		);
	});

	it("reads GDELT seendate", () => {
		expect(gdeltToIso("20230525T001500Z")).toBe("2023-05-25T00:15:00Z");
	});

	it("finds the local trading date of a UTC timestamp", () => {
		expect(localDate("2025-11-20T03:00:00Z", "America/New_York")).toBe(
			"2025-11-19",
		);
	});

	it("merges and clips windows", () => {
		expect(
			mergeWindows([
				{ from: "2025-11-10", to: "2025-11-12" },
				{ from: "2025-11-01", to: "2025-11-03" },
				{ from: "2025-11-13", to: "2025-11-14" },
			]),
		).toEqual([
			{ from: "2025-11-01", to: "2025-11-03" },
			{ from: "2025-11-10", to: "2025-11-14" },
		]);
		expect(
			clipWindows(
				[{ from: "2025-10-28", to: "2025-11-02" }],
				"2025-11-01",
				"2025-11-30",
			),
		).toEqual([{ from: "2025-11-01", to: "2025-11-02" }]);
		expect(yearBefore("2024-02-29")).toBe("2023-02-28");
	});
});

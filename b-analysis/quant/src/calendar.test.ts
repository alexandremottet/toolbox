import { describe, expect, it } from "vitest";
import { weekdays } from "./__fixtures__/synthetic";
import {
	MARKETS,
	localDateTime,
	nextTradingDay,
	previousTradingDay,
	reactionSession,
	sessionFromEarningsTime,
	tradingDays,
} from "./calendar";

// US calendar for Oct–Dec 2024 without Thanksgiving (Nov 28) and Christmas.
const US = weekdays("2024-10-01", 70, ["2024-11-28", "2024-12-25"]);
const NL = weekdays("2024-10-01", 30);

describe("tradingDays", () => {
	it("returns unique ascending dates from the prices", () => {
		const bar = (date: string) => ({
			date,
			open: 1,
			high: 1,
			low: 1,
			close: 1,
			adjClose: 1,
			volume: 1,
		});
		expect(
			tradingDays([bar("2024-01-03"), bar("2024-01-02"), bar("2024-01-03")]),
		).toEqual(["2024-01-02", "2024-01-03"]);
	});
	it("is empty for no prices", () => {
		expect(tradingDays([])).toEqual([]);
	});
});

describe("reactionSession (US)", () => {
	it("after the close on a Thursday → Friday", () => {
		expect(
			reactionSession(
				"2024-10-31T16:30:00-04:00",
				"America/New_York",
				US,
				"16:00",
			),
		).toBe("2024-11-01");
	});
	it("after the close on a Friday → Monday", () => {
		expect(reactionSession("2024-11-01T16:30:00-04:00", "US", US)).toBe(
			"2024-11-04",
		);
	});
	it("before the open → same day", () => {
		expect(reactionSession("2024-10-31T08:00:00-04:00", "US", US)).toBe(
			"2024-10-31",
		);
	});
	it("during the session → same day", () => {
		expect(reactionSession("2024-10-31T12:15:00-04:00", "US", US)).toBe(
			"2024-10-31",
		);
	});
	it("exactly at the close → next day", () => {
		expect(reactionSession("2024-10-31T16:00:00-04:00", "US", US)).toBe(
			"2024-11-01",
		);
	});
	it("one second before the close → same day", () => {
		expect(reactionSession("2024-10-31T15:59:59-04:00", "US", US)).toBe(
			"2024-10-31",
		);
	});
	it("on Thanksgiving → next trading day (from the price series, not a hardcoded calendar)", () => {
		expect(reactionSession("2024-11-28T10:00:00-05:00", "US", US)).toBe(
			"2024-11-29",
		);
	});
	it("the evening before Thanksgiving → the Friday after", () => {
		expect(reactionSession("2024-11-27T18:00:00-05:00", "US", US)).toBe(
			"2024-11-29",
		);
	});
	it("on a Saturday → Monday", () => {
		expect(reactionSession("2024-11-02T11:00:00-04:00", "US", US)).toBe(
			"2024-11-04",
		);
	});
	it("converts UTC to New York time, EST in winter", () => {
		// 20:30Z = 15:30 EST → still in session
		expect(reactionSession("2024-12-10T20:30:00Z", "US", US)).toBe(
			"2024-12-10",
		);
		// 21:30Z = 16:30 EST → next day
		expect(reactionSession("2024-12-10T21:30:00Z", "US", US)).toBe(
			"2024-12-11",
		);
	});
	it("converts UTC to New York time, EDT in summer", () => {
		// 20:30Z = 16:30 EDT → after close
		expect(reactionSession("2024-10-15T20:30:00Z", "US", US)).toBe(
			"2024-10-16",
		);
	});
	it("handles the late-night UTC date rollover", () => {
		// 02:00Z on the 16th is 22:00 on the 15th in New York → the 16th
		expect(reactionSession("2024-10-16T02:00:00Z", "US", US)).toBe(
			"2024-10-16",
		);
		// 03:30Z Saturday = 23:30 Friday NY → Monday
		expect(reactionSession("2024-11-02T03:30:00Z", "US", US)).toBe(
			"2024-11-04",
		);
	});
	it("reads a timestamp without offset as exchange wall-clock time", () => {
		expect(reactionSession("2024-10-31 16:30:00", "US", US)).toBe("2024-11-01");
		expect(reactionSession("2024-10-31T09:00", "US", US)).toBe("2024-10-31");
	});
	it("treats a date-only timestamp as that day (or the next session)", () => {
		expect(reactionSession("2024-10-31", "US", US)).toBe("2024-10-31");
		expect(reactionSession("2024-11-28", "US", US)).toBe("2024-11-29");
	});
	it("accepts fractional seconds and compact offsets", () => {
		expect(reactionSession("2024-10-31T16:30:00.123-0400", "US", US)).toBe(
			"2024-11-01",
		);
	});
	it("accepts a custom market spec", () => {
		const spec = { tz: "Asia/Tokyo", open: "09:00", close: "15:00" };
		expect(reactionSession("2024-10-31T06:30:00Z", spec, US)).toBe(
			"2024-11-01",
		); // 15:30 JST
		expect(reactionSession("2024-10-31T05:30:00Z", spec, US)).toBe(
			"2024-10-31",
		); // 14:30 JST
	});
	it("accepts unsorted day lists", () => {
		expect(
			reactionSession("2024-10-31T16:30:00-04:00", "US", [...US].reverse()),
		).toBe("2024-11-01");
	});
	it("projects to the next weekday past the end of the price data", () => {
		const days = ["2024-10-30", "2024-10-31"];
		expect(reactionSession("2024-10-31T16:30:00-04:00", "US", days)).toBe(
			"2024-11-01",
		);
		expect(reactionSession("2024-11-01T16:30:00-04:00", "US", days)).toBe(
			"2024-11-04",
		);
		expect(reactionSession("2024-11-01T10:00:00-04:00", "US", days)).toBe(
			"2024-11-01",
		);
	});
	it("throws on garbage", () => {
		expect(() => reactionSession("yesterday", "US", US)).toThrow(RangeError);
	});
});

describe("reactionSession (Euronext Amsterdam)", () => {
	it("ASML at 07:00 Amsterdam → same day", () => {
		expect(reactionSession("2024-10-15T07:00:00+02:00", "EU", NL)).toBe(
			"2024-10-15",
		);
	});
	it("the same instant in UTC → same day", () => {
		expect(reactionSession("2024-10-15T05:00:00Z", MARKETS.EU, NL)).toBe(
			"2024-10-15",
		);
	});
	it("17:00 Amsterdam is still in session, 17:30 is not", () => {
		expect(reactionSession("2024-10-15T17:00:00+02:00", "EU", NL)).toBe(
			"2024-10-15",
		);
		expect(reactionSession("2024-10-15T17:30:00+02:00", "EU", NL)).toBe(
			"2024-10-16",
		);
	});
	it("a US-afternoon timestamp is after the Amsterdam close", () => {
		expect(reactionSession("2024-10-15T12:00:00-04:00", "EU", NL)).toBe(
			"2024-10-16",
		);
	});
	it("accepts tz + close positionally", () => {
		expect(
			reactionSession(
				"2024-10-15T17:45:00+02:00",
				"Europe/Amsterdam",
				NL,
				"17:30",
			),
		).toBe("2024-10-16");
	});
	it("handles the week the US and EU DST switches differ", () => {
		// 2024-03-12: New York already on EDT (-4), Amsterdam still CET (+1).
		const days = weekdays("2024-03-04", 10);
		expect(reactionSession("2024-03-12T16:15:00Z", "EU", days)).toBe(
			"2024-03-12",
		); // 17:15 CET
		expect(reactionSession("2024-03-12T16:45:00Z", "EU", days)).toBe(
			"2024-03-13",
		); // 17:45 CET
		expect(reactionSession("2024-03-12T19:45:00Z", "US", days)).toBe(
			"2024-03-12",
		); // 15:45 EDT
		expect(reactionSession("2024-03-12T20:15:00Z", "US", days)).toBe(
			"2024-03-13",
		); // 16:15 EDT
	});
});

describe("sessionFromEarningsTime", () => {
	it("bmo → that day", () => {
		expect(sessionFromEarningsTime("2024-10-31", "bmo", US)).toBe("2024-10-31");
	});
	it("amc → next trading day", () => {
		expect(sessionFromEarningsTime("2024-10-31", "amc", US)).toBe("2024-11-01");
		expect(sessionFromEarningsTime("2024-11-01", "AMC", US)).toBe("2024-11-04");
	});
	it("amc the day before a holiday skips it", () => {
		expect(sessionFromEarningsTime("2024-11-27", "amc", US)).toBe("2024-11-29");
	});
	it("bmo on a non-trading day → next trading day", () => {
		expect(sessionFromEarningsTime("2024-11-28", "bmo", US)).toBe("2024-11-29");
	});
	it("a clock time is read in the exchange time zone", () => {
		expect(sessionFromEarningsTime("2024-10-31", "16:30", US)).toBe(
			"2024-11-01",
		);
		expect(sessionFromEarningsTime("2024-10-31", "8:00", US)).toBe(
			"2024-10-31",
		);
		expect(sessionFromEarningsTime("2024-10-16", "17:45:00", NL, "EU")).toBe(
			"2024-10-17",
		);
		expect(sessionFromEarningsTime("2024-10-16", "07:00", NL, "EU")).toBe(
			"2024-10-16",
		);
	});
	it('an unknown time (FMP "--") → that day', () => {
		expect(sessionFromEarningsTime("2024-10-31", "--", US)).toBe("2024-10-31");
		expect(sessionFromEarningsTime("2024-10-31", "", US)).toBe("2024-10-31");
	});
});

describe("helpers", () => {
	it("nextTradingDay / previousTradingDay", () => {
		expect(nextTradingDay("2024-11-28", US)).toBe("2024-11-29");
		expect(nextTradingDay("2024-11-27", US, true)).toBe("2024-11-29");
		expect(previousTradingDay("2024-11-29", US)).toBe("2024-11-27");
		expect(previousTradingDay(US[0] as string, US)).toBeUndefined();
	});
	it("localDateTime", () => {
		expect(localDateTime("2024-10-16T02:00:00Z", "America/New_York")).toEqual({
			date: "2024-10-15",
			time: "22:00:00",
		});
		expect(localDateTime("2024-10-16", "America/New_York")).toEqual({
			date: "2024-10-16",
			time: undefined,
		});
	});
});

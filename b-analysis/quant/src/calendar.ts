import type { PriceBar } from "@toolbox/b-analysis-core";
import { formatInTimeZone } from "date-fns-tz";
import {
	addCalendarDays,
	isIsoDate,
	isWeekend,
	lowerBound,
	sortedUnique,
	upperBound,
} from "./dates";

export type MarketId = "US" | "EU";
export interface MarketSpec {
	tz: string;
	/** HH:mm local exchange time */
	open: string;
	/** HH:mm local exchange time */
	close: string;
}

export const MARKETS: Record<MarketId, MarketSpec> = {
	US: { tz: "America/New_York", open: "09:30", close: "16:00" },
	EU: { tz: "Europe/Amsterdam", open: "09:00", close: "17:30" },
};

export const resolveMarket = (m: MarketId | MarketSpec): MarketSpec =>
	typeof m === "string" ? MARKETS[m] : m;

export const tradingDays = (prices: readonly PriceBar[]): string[] =>
	sortedUnique(prices.map((p) => p.date));

// Past the end of the price data we have no holiday information, so we project to weekdays.
const projectWeekday = (after: string): string => {
	let d = addCalendarDays(after, 1);
	while (isWeekend(d)) d = addCalendarDays(d, 1);
	return d;
};

/** First trading day >= date (or > date when strict). Projects to the next weekday past the data. */
export const nextTradingDay = (
	date: string,
	days: readonly string[],
	strict = false,
): string => {
	const i = strict ? upperBound(days, date) : lowerBound(days, date);
	const found = days[i];
	if (found !== undefined) return found;
	if (!strict && !isWeekend(date)) return date;
	return projectWeekday(date);
};

/** Last trading day strictly before date, if any. */
export const previousTradingDay = (
	date: string,
	days: readonly string[],
): string | undefined => days[lowerBound(days, date) - 1];

const DATETIME =
	/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

const normalizeHm = (hm: string): string => {
	const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hm.trim());
	if (!m) throw new RangeError(`not a HH:mm time: ${hm}`);
	return `${(m[1] as string).padStart(2, "0")}:${m[2]}:${m[3] ?? "00"}`;
};

/**
 * Local exchange date and time of a timestamp. A timestamp without an offset is read as
 * exchange wall-clock time; a date-only string has no time.
 */
export const localDateTime = (
	timestamp: string,
	tz: string,
): { date: string; time: string | undefined } => {
	const s = timestamp.trim();
	if (isIsoDate(s)) return { date: s, time: undefined };
	const m = DATETIME.exec(s);
	if (!m) throw new RangeError(`not an ISO timestamp: ${timestamp}`);
	const [, date, hh, mm, ss, offset] = m as unknown as [
		string,
		string,
		string,
		string,
		string?,
		string?,
	];
	if (!offset) return { date, time: `${hh}:${mm}:${ss ?? "00"}` };
	const instant = new Date(s.replace(" ", "T"));
	if (Number.isNaN(instant.getTime()))
		throw new RangeError(`invalid timestamp: ${timestamp}`);
	const local = formatInTimeZone(instant, tz, "yyyy-MM-dd HH:mm:ss");
	return { date: local.slice(0, 10), time: local.slice(11) };
};

/**
 * The first trading session that can react to something published at `timestamp`.
 * Before the open or during the session → that day; at/after the close or on a non-trading
 * day → the next trading day. `days` must be ascending (use `tradingDays`).
 */
export function reactionSession(
	timestamp: string,
	tzOrMarket: string | MarketId | MarketSpec,
	days: readonly string[],
	marketClose?: string,
): string {
	const spec =
		typeof tzOrMarket === "object"
			? tzOrMarket
			: tzOrMarket === "US" || tzOrMarket === "EU"
				? MARKETS[tzOrMarket]
				: { tz: tzOrMarket, open: "09:30", close: marketClose ?? "16:00" };
	const close = normalizeHm(marketClose ?? spec.close);
	const sorted = sortedUnique(days);
	const { date, time } = localDateTime(timestamp, spec.tz);
	if (time === undefined || time < close) return nextTradingDay(date, sorted);
	return nextTradingDay(date, sorted, true);
}

/**
 * Session for an earnings release given FMP's `time` field: 'bmo' → that day, 'amc' → next
 * trading day, 'HH:mm' → by the clock, anything else (unknown) → that day.
 */
export function sessionFromEarningsTime(
	date: string,
	time: "bmo" | "amc" | string,
	days: readonly string[],
	market: MarketId | MarketSpec = "US",
): string {
	const sorted = sortedUnique(days);
	const t = time.trim().toLowerCase();
	if (t === "amc" || t === "after market close" || t === "post-market")
		return nextTradingDay(date, sorted, true);
	if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) {
		return reactionSession(
			`${date}T${normalizeHm(t)}`,
			resolveMarket(market),
			sorted,
		);
	}
	return nextTradingDay(date, sorted);
}

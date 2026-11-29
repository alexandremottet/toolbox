import type {
	Article,
	Bundle,
	DateWindow,
} from "@toolbox/b-analysis-collector";
import {
	type MarketSpec,
	type Move,
	addCalendarDays,
	detectMoves,
	localDateTime,
	nextTradingDay,
	reactionSession,
	sessionFromEarningsTime,
	tradingDays,
} from "@toolbox/b-analysis-quant";
import { marketOf } from "./market";

export type EarningsRow = Bundle["earnings"][number];

/** 8-K items that always make an event: results, material agreement, acquisition, officers. */
export const FORCED_ITEMS = ["2.02", "1.01", "2.01", "5.02"] as const;

export interface PlannedEvent {
	session: string;
	move?: Move;
	earnings?: EarningsRow;
	filings: Article[];
	timestamp?: string;
	forced: ("earnings" | "filing")[];
}

export interface Plan {
	market: MarketSpec;
	days: string[];
	events: PlannedEvent[];
}

const isForcedFiling = (a: Article): boolean =>
	a.kind === "sec_filing" &&
	(a.items ?? []).some((i) => (FORCED_ITEMS as readonly string[]).includes(i));

const earningsSession = (
	row: EarningsRow,
	days: string[],
	market: MarketSpec,
	resultsFilings: { session: string; localDate: string; at: string }[],
	moveDays: Set<string>,
): { session: string; timestamp?: string } => {
	const near = resultsFilings.find(
		(f) =>
			f.localDate >= addCalendarDays(row.date, -1) &&
			f.localDate <= addCalendarDays(row.date, 1),
	);
	if (near) return { session: near.session, timestamp: near.at };
	if (row.time)
		return {
			session: sessionFromEarningsTime(row.date, row.time, days, market),
		};
	// FMP gives no release time on the free plan: it is either before the open or after the close.
	const same = nextTradingDay(row.date, days);
	const next = nextTradingDay(row.date, days, true);
	if (!moveDays.has(same) && moveDays.has(next)) return { session: next };
	return { session: same };
};

/** Sessions to explain: detected moves, plus every reported earnings date and key 8-K filing. */
export const planEvents = (bundle: Bundle, asOf: string): Plan => {
	const market = marketOf(bundle.stock);
	const days = tradingDays(bundle.prices);
	const last = days[days.length - 1];
	const plan: Plan = { market, days, events: [] };
	if (!last) return plan;
	const to = [bundle.range.to, asOf, last].sort()[0] as string;
	const from = bundle.range.from;
	const inRange = (s: string) => s >= from && s <= to;

	const bySession = new Map<string, PlannedEvent>();
	const at = (session: string): PlannedEvent => {
		let e = bySession.get(session);
		if (!e) {
			e = { session, filings: [], forced: [] };
			bySession.set(session, e);
		}
		return e;
	};

	const moves = detectMoves(bundle.prices, bundle.market, { from, to });
	for (const m of moves) at(m.date).move = m;
	const moveDays = new Set(moves.map((m) => m.date));

	const filings = bundle.news.filter(isForcedFiling).map((a) => ({
		article: a,
		session: reactionSession(a.publishedAt, market, days),
		localDate: localDateTime(a.publishedAt, market.tz).date,
	}));
	for (const f of filings) {
		if (!inRange(f.session)) continue;
		const e = at(f.session);
		e.filings.push(f.article);
		e.timestamp ??= f.article.publishedAt;
		if (!e.forced.includes("filing")) e.forced.push("filing");
	}

	const results = filings
		.filter((f) => f.article.items?.includes("2.02"))
		.map((f) => ({
			session: f.session,
			localDate: f.localDate,
			at: f.article.publishedAt,
		}));
	for (const row of bundle.earnings) {
		if (
			row.date > asOf ||
			row.epsActual === null ||
			row.epsActual === undefined
		)
			continue;
		const { session, timestamp } = earningsSession(
			row,
			days,
			market,
			results,
			moveDays,
		);
		if (!inRange(session)) continue;
		const e = at(session);
		e.earnings = row;
		if (timestamp) e.timestamp ??= timestamp;
		if (!e.forced.includes("earnings")) e.forced.push("earnings");
	}

	plan.events = [...bySession.values()].sort((a, b) =>
		a.session < b.session ? -1 : 1,
	);
	return plan;
};

/** Collector windows for pass 2: [session-3d, session+2d] around every planned event. */
export const eventWindows = (plan: Plan): DateWindow[] =>
	plan.events.map((e) => ({
		from: addCalendarDays(e.session, -3),
		to: addCalendarDays(e.session, 2),
	}));

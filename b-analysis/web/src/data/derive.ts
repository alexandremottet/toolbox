import type {
	Event,
	Prediction,
	PricesFile,
	Trend,
} from "@toolbox/b-analysis-core";
import type { EventCopy } from "./hooks";

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const isFuture = (e: Event, today = todayIso()): boolean =>
	e.date > today && !e.reaction;

/** One entry per event id: the copy stored under the event's first ticker wins. */
export const uniqueEvents = (copies: EventCopy[]): Event[] => {
	const out = new Map<string, EventCopy>();
	for (const copy of copies) {
		const prev = out.get(copy.event.id);
		if (
			!prev ||
			(copy.ticker === copy.event.tickers[0] && prev.ticker !== copy.ticker)
		)
			out.set(copy.event.id, copy);
	}
	return [...out.values()].map((c) => c.event);
};

export const copiesOf = (copies: EventCopy[], id: string): EventCopy[] =>
	copies.filter((c) => c.event.id === id);

export const absCar = (e: Event): number => Math.abs(e.reaction?.car ?? 0);

export const closesAround = (
	prices: PricesFile | undefined,
	date: string,
	before = 10,
	after = 30,
): number[] => {
	if (!prices) return [];
	const i = prices.points.findIndex((p) => p.date >= date);
	if (i < 0) return [];
	return prices.points
		.slice(Math.max(0, i - before), i + after)
		.map((p) => p.close);
};

export const closesBetween = (
	prices: PricesFile | undefined,
	from: string,
	to: string,
): number[] =>
	prices?.points
		.filter((p) => p.date >= from && p.date <= to)
		.map((p) => p.close) ?? [];

export const weekly = (values: number[]): number[] =>
	values.filter((_, i) => i % 5 === 0 || i === values.length - 1);

export const sliceAround = (
	prices: PricesFile,
	date: string,
	before = 40,
	after = 40,
): PricesFile => {
	const i = prices.points.findIndex((p) => p.date >= date);
	const at = i < 0 ? prices.points.length - 1 : i;
	return {
		...prices,
		points: prices.points.slice(Math.max(0, at - before), at + after),
	};
};

/** Return over the last ~252 sessions (or the whole file if shorter), with the benchmark's. */
export const yearChange = (
	prices: PricesFile | undefined,
): { ret: number; bench?: number } | undefined => {
	const pts = prices?.points;
	if (!pts || pts.length < 2) return undefined;
	const first = pts[Math.max(0, pts.length - 253)];
	const last = pts[pts.length - 1];
	if (!first || !last || !first.close) return undefined;
	const ret = last.close / first.close - 1;
	const bench =
		first.benchmark && last.benchmark
			? last.benchmark / first.benchmark - 1
			: undefined;
	return bench === undefined ? { ret } : { ret, bench };
};

const minusYears = (iso: string, years: number): string =>
	`${String(Number(iso.slice(0, 4)) - years).padStart(4, "0")}${iso.slice(4, 10)}`;

/** Largest |change| trend ending in the 2 years before the latest data (not before today: a dictionary can be historical). */
export const heroTrend = (trends: Trend[]): Trend | undefined => {
	const latest = trends.reduce((m, t) => (t.end > m ? t.end : m), "");
	if (!latest) return undefined;
	const cutoff = minusYears(latest, 2);
	return trends
		.filter((t) => t.end >= cutoff)
		.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
};

export const trendEvents = (trend: Trend, events: Event[]): Event[] => {
	const mine = events.filter(
		(e) => e.tickers.includes(trend.ticker) && e.reaction && !e.confounded,
	);
	const drivers = trend.drivers.flatMap((id) =>
		mine.filter((e) => e.id === id),
	);
	const inside = mine
		.filter(
			(e) =>
				e.date >= trend.start &&
				e.date <= trend.end &&
				!trend.drivers.includes(e.id),
		)
		.sort(
			(a, b) =>
				Math.abs(b.reaction?.abnormal.d1 ?? 0) -
				Math.abs(a.reaction?.abnormal.d1 ?? 0),
		);
	return [...drivers, ...inside]
		.slice(0, 4)
		.sort((a, b) => a.date.localeCompare(b.date));
};

const surprises = (e: Event): number[] =>
	e.expectations.flatMap((x) => {
		if (x.kind === "price_target") return [];
		const s =
			x.surprisePct ??
			(x.actual !== undefined && x.expected
				? (x.actual - x.expected) / Math.abs(x.expected)
				: undefined);
		return s === undefined ? [] : [s];
	});

/** Largest signed earnings/guidance surprise of an event. */
export const surpriseOf = (e: Event): number | undefined =>
	surprises(e).reduce<number | undefined>(
		(b, s) => (b === undefined || Math.abs(s) > Math.abs(b) ? s : b),
		undefined,
	);

/** Worst miss among an event's expectations (most negative surprise). */
export const missOf = (e: Event): number | undefined => {
	const neg = surprises(e).filter((s) => s < 0);
	return neg.length ? Math.min(...neg) : undefined;
};

export const biggestSurprises = (events: Event[], n = 6): Event[] =>
	events
		.filter((e) => e.reaction && (surpriseOf(e) ?? 0) > 0 && !e.confounded)
		.sort((a, b) => (surpriseOf(b) ?? 0) - (surpriseOf(a) ?? 0))
		.slice(0, n);

export const biggestMisses = (events: Event[], n = 6): Event[] =>
	events
		.filter((e) => e.reaction && missOf(e) !== undefined)
		.sort((a, b) => (missOf(a) ?? 0) - (missOf(b) ?? 0))
		.slice(0, n);

export const GOOD_NEWS_CAR = -0.03;

export const goodNewsPriceDown = (events: Event[], n = 6): Event[] =>
	events
		.filter(
			(e) =>
				e.expectedImpact === "up" && (e.reaction?.car ?? 0) < GOOD_NEWS_CAR,
		)
		.sort((a, b) => (a.reaction?.car ?? 0) - (b.reaction?.car ?? 0))
		.slice(0, n);

export const mostWrongCalls = (
	predictions: Prediction[],
	n = 6,
): Prediction[] =>
	predictions
		.filter((p) => p.verdict === "wrong" && p.outcome)
		.sort(
			(a, b) =>
				Math.abs(b.outcome?.changePct ?? 0) -
				Math.abs(a.outcome?.changePct ?? 0),
		)
		.slice(0, n);

export type Agreement = "match" | "mismatch" | "flat" | "none";

/** Did the measured reaction go the way the news suggested? */
export const agreement = (e: Event): Agreement => {
	const car = e.reaction?.car;
	if (car === undefined) return "none";
	if (Math.abs(car) < 0.01) return "flat";
	if (e.expectedImpact === "neutral") return "none";
	return car > 0 === (e.expectedImpact === "up") ? "match" : "mismatch";
};

/** Predictions about an event: linked by id, or same ticker with a horizon covering the reaction session. */
export const predictionsFor = (
	e: Event,
	predictions: Prediction[],
): Prediction[] => {
	const session = e.reaction?.sessionDate ?? e.date;
	return predictions.filter((p) => {
		if (p.eventId) return p.eventId === e.id;
		if (!e.tickers.includes(p.ticker)) return false;
		const published = p.source.publishedAt.slice(0, 10);
		const end = p.outcome?.measuredAt;
		return published <= session && end !== undefined && end >= session;
	});
};

/** Simple market-adjusted return from prices.json, for related stocks that have no reaction of their own. */
export const estimateReaction = (prices: PricesFile, session: string) => {
	const pts = prices.points;
	const i = pts.findIndex((p) => p.date >= session);
	if (i < 1) return undefined;
	const base = pts[i - 1];
	if (!base) return undefined;
	const h = (n: number) => {
		const end = pts[Math.min(pts.length - 1, i + n - 1)];
		if (!end) return { ret: 0, ab: 0 };
		const ret = end.close / base.close - 1;
		const bench =
			base.benchmark && end.benchmark ? end.benchmark / base.benchmark - 1 : 0;
		return { ret, ab: ret - bench };
	};
	return {
		sessionDate: pts[i]?.date ?? session,
		ret: { d1: h(1).ret, d5: h(5).ret, d20: h(20).ret },
		abnormal: { d1: h(1).ab, d5: h(5).ab, d20: h(20).ab },
		car: h(6).ab,
	};
};

export const yearsOf = (events: Event[]): string[] =>
	[...new Set(events.map((e) => e.date.slice(0, 4)))].sort().reverse();

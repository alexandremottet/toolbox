import type {
	Outcome,
	Prediction,
	PriceBar,
	Verdict,
} from "@toolbox/b-analysis-core";
import {
	localDateTime,
	nextTradingDay,
	reactionSession,
	resolveMarket,
} from "./calendar";
import type { MarketId, MarketSpec } from "./calendar";
import { addCalendarDays, lowerBound, sortedBars, upperBound } from "./dates";
import { alignBars, fitAt } from "./marketModel";

type Direction = Prediction["direction"];

export interface Actuals {
	eps?: number;
	revenue?: number;
	/** consensus at the time, to judge the direction of a miss */
	epsExpected?: number;
	revenueExpected?: number;
}

export interface ScoreOptions {
	market?: MarketId | MarketSpec;
	/** price/eps/revenue target tolerance (default 0.05) */
	tolerance?: number;
}

const NEUTRAL_BAND = 0.05;

const hits = (change: number, direction: Direction): boolean =>
	direction === "up"
		? change > 0
		: direction === "down"
			? change < 0
			: Math.abs(change) <= NEUTRAL_BAND;

/**
 * Share of all historical windows of `horizonDays` calendar days (start at each session, end at
 * the first session on/after start + horizon) whose return went `direction`. 0.5 when no window fits.
 */
export function baselineHitRate(
	prices: readonly PriceBar[],
	direction: Direction,
	horizonDays: number,
): number {
	const bars = sortedBars(prices);
	let n = 0;
	let k = 0;
	let j = 0;
	for (let i = 0; i < bars.length; i++) {
		const start = bars[i] as PriceBar;
		const target = addCalendarDays(start.date, horizonDays);
		j = Math.max(j, i + 1);
		while (j < bars.length && (bars[j] as PriceBar).date < target) j++;
		if (j >= bars.length) break;
		n++;
		if (hits((bars[j] as PriceBar).adjClose / start.adjClose - 1, direction))
			k++;
	}
	return n > 0 ? k / n : 0.5;
}

const withoutOutcome = (p: Prediction, verdict: Verdict): Prediction => {
	const { outcome: _drop, ...rest } = p;
	return { ...rest, verdict };
};

interface PriceOutcome {
	measuredAt: string;
	baseClose: number;
	/** price at measuredAt in the base day's (pre-split) units */
	priceInBaseUnits: number;
	change: number;
	abnormal: number;
	threshold: number;
	baseline: number;
}

const priceOutcome = (
	p: Prediction,
	stock: PriceBar[],
	market: readonly PriceBar[],
	spec: MarketSpec,
	target: string,
	direction: Direction,
): PriceOutcome | "pending" | "unscorable" => {
	const days = stock.map((b) => b.date);
	const session = reactionSession(p.source.publishedAt, spec, days);
	const s = lowerBound(days, session);
	if (s === 0) return "unscorable";
	const m = lowerBound(days, target);
	if (m >= stock.length) return "pending";
	const base = stock[s - 1] as PriceBar;
	const end = stock[m] as PriceBar;
	const a = alignBars(stock, market);
	const model = fitAt(a, s, session);
	let abnormal = 0;
	for (let i = s; i <= m; i++) {
		const rs = a.rs[i];
		const rm = a.rm[i];
		if (rs !== undefined && rm !== undefined)
			abnormal += rs - model.alpha - model.beta * rm;
	}
	const h = m - s + 1;
	return {
		measuredAt: end.date,
		baseClose: base.close,
		priceInBaseUnits: (base.close * end.adjClose) / base.adjClose,
		change: end.adjClose / base.adjClose - 1,
		abnormal,
		threshold: model.residualStd * Math.sqrt(h),
		baseline: baselineHitRate(stock.slice(0, s), direction, p.horizonDays),
	};
};

const outcomeOf = (po: PriceOutcome, actual: number): Outcome => ({
	measuredAt: po.measuredAt,
	actual,
	changePct: po.change,
	abnormalPct: po.abnormal,
	baselineHitRate: po.baseline,
});

const sign = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);
const dirSign = (d: Direction): number =>
	d === "up" ? 1 : d === "down" ? -1 : 0;
const within = (actual: number, target: number, tol: number): boolean =>
	Math.abs(actual - target) <= tol * Math.max(Math.abs(target), Number.EPSILON);

/**
 * Scores a prediction against what happened, using only data up to `asOf`. Measured at the
 * first session on/after publication + horizonDays (calendar), against the last close before
 * the first session that could react to the publication.
 */
export function scorePrediction(
	p: Prediction,
	prices: readonly PriceBar[],
	market: readonly PriceBar[],
	asOf: string,
	actuals?: Actuals,
	opts: ScoreOptions = {},
): Prediction {
	const spec = resolveMarket(opts.market ?? "US");
	const tol = opts.tolerance ?? 0.05;
	const metric = p.target?.metric;
	const hasTarget = p.target !== undefined && metric !== "other";
	if (p.direction === "neutral" && !hasTarget)
		return withoutOutcome(p, "unscorable");

	const published = localDateTime(p.source.publishedAt, spec.tz).date;
	const target = addCalendarDays(published, p.horizonDays);
	if (asOf < target) return withoutOutcome(p, "pending");

	const upTo = (bars: readonly PriceBar[]) => {
		const sorted = sortedBars(bars);
		return sorted.slice(
			0,
			upperBound(
				sorted.map((b) => b.date),
				asOf,
			),
		);
	};
	const stock = upTo(prices);
	const mkt = upTo(market);

	if (metric === "eps" || metric === "revenue") {
		const actual = metric === "eps" ? actuals?.eps : actuals?.revenue;
		const expected =
			metric === "eps" ? actuals?.epsExpected : actuals?.revenueExpected;
		if (actual === undefined || p.target === undefined)
			return withoutOutcome(p, "unscorable");
		const tv = p.target.value;
		const d = dirSign(p.direction);
		const verdict: Verdict = within(actual, tv, tol)
			? "right"
			: d !== 0 && expected !== undefined && sign(actual - expected) === d
				? "partly"
				: "wrong";
		const po = priceOutcome(p, stock, mkt, spec, target, p.direction);
		const outcome: Outcome =
			typeof po === "string"
				? {
						measuredAt: nextTradingDay(
							target,
							stock.map((b) => b.date),
						),
						actual,
						changePct: 0,
						abnormalPct: 0,
						baselineHitRate: 0.5,
					}
				: outcomeOf(po, actual);
		return { ...p, verdict, outcome };
	}

	if (metric === "price" && p.target) {
		const tv = p.target.value;
		const pre = priceOutcome(p, stock, mkt, spec, target, p.direction);
		if (typeof pre === "string") return withoutOutcome(p, pre);
		const implied: Direction =
			p.direction !== "neutral"
				? p.direction
				: tv > pre.baseClose
					? "up"
					: tv < pre.baseClose
						? "down"
						: "neutral";
		const po =
			implied === p.direction
				? pre
				: priceOutcome(p, stock, mkt, spec, target, implied);
		if (typeof po === "string") return withoutOutcome(p, po);
		const verdict: Verdict = within(po.priceInBaseUnits, tv, tol)
			? "right"
			: implied !== "neutral" && sign(po.change) === dirSign(implied)
				? "partly"
				: "wrong";
		return { ...p, verdict, outcome: outcomeOf(po, po.priceInBaseUnits) };
	}

	const po = priceOutcome(p, stock, mkt, spec, target, p.direction);
	if (typeof po === "string") return withoutOutcome(p, po);
	const d = dirSign(p.direction);
	const abnormalRight =
		sign(po.abnormal) === d && Math.abs(po.abnormal) > po.threshold;
	const rawRight = sign(po.change) === d;
	const verdict: Verdict = abnormalRight
		? "right"
		: rawRight
			? "partly"
			: "wrong";
	return { ...p, verdict, outcome: outcomeOf(po, po.priceInBaseUnits) };
}

export interface PublisherStats {
	publisher: string;
	n: number;
	right: number;
	partly: number;
	wrong: number;
	/** (right + 0.5·partly) / n */
	hitRate: number;
	/** mean naive baseline of the scored predictions */
	baseline: number;
	edge: number;
}

/** Hit rate per publisher against the naive baseline; each prediction id counts once per publisher. */
export function publisherStats(
	predictions: readonly Prediction[],
): PublisherStats[] {
	const groups = new Map<string, Map<string, Prediction>>();
	for (const p of predictions) {
		if (
			p.verdict !== "right" &&
			p.verdict !== "wrong" &&
			p.verdict !== "partly"
		)
			continue;
		const g = groups.get(p.source.publisher) ?? new Map<string, Prediction>();
		g.set(p.id, p);
		groups.set(p.source.publisher, g);
	}
	const out: PublisherStats[] = [];
	for (const [publisher, g] of groups) {
		const ps = [...g.values()];
		const count = (v: Verdict) => ps.filter((p) => p.verdict === v).length;
		const right = count("right");
		const partly = count("partly");
		const n = ps.length;
		const hitRate = (right + 0.5 * partly) / n;
		const bs = ps.flatMap((p) =>
			p.outcome ? [p.outcome.baselineHitRate] : [],
		);
		const baseline = bs.length
			? bs.reduce((s, x) => s + x, 0) / bs.length
			: 0.5;
		out.push({
			publisher,
			n,
			right,
			partly,
			wrong: n - right - partly,
			hitRate,
			baseline,
			edge: hitRate - baseline,
		});
	}
	return out.sort(
		(a, b) => b.n - a.n || a.publisher.localeCompare(b.publisher),
	);
}

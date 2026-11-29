import {
	type Alpha,
	METHOD_IDS,
	type MethodId,
	type MethodStats,
	type PriceBar,
	type Rate,
	type Signal,
} from "@toolbox/b-analysis-core";
import { dailyReturns, mean, olsHac, wilson } from "@toolbox/b-analysis-quant";

const scored = (s: Signal) =>
	s.verdict === "right" || s.verdict === "partly" || s.verdict === "wrong";
const dirSign = (s: Signal) =>
	s.direction === "up" ? 1 : s.direction === "down" ? -1 : 0;

export function rateOf(signals: readonly Signal[]): Rate {
	const xs = signals.filter(scored);
	const right = xs.filter((s) => s.verdict === "right").length;
	const partly = xs.filter((s) => s.verdict === "partly").length;
	const n = xs.length;
	const k = right + 0.5 * partly;
	const hitRate = n ? k / n : 0;
	const baseline = n
		? mean(xs.map((s) => s.outcome?.baselineHitRate ?? 0.5))
		: 0.5;
	return {
		n,
		right,
		partly,
		wrong: n - right - partly,
		hitRate,
		ci: wilson(k, n),
		baseline,
		edge: n ? hitRate - baseline : 0,
		meanAbnormal: n
			? mean(xs.map((s) => dirSign(s) * (s.outcome?.abnormal ?? 0)))
			: 0,
	};
}

export const MIN_EXPOSED_DAYS = 60;

/**
 * The method as a paper strategy: on each day, the average of direction × stock return over its
 * active signals (asOf < day ≤ asOf + horizon), flat otherwise. Regressed on the benchmark with
 * Newey-West errors, in the spirit of residual-edge-analyzer.
 */
export function alphaOf(
	signals: readonly Signal[],
	bars: Readonly<Record<string, readonly PriceBar[]>>,
	market: readonly PriceBar[],
	until: string,
): Alpha | undefined {
	const active = signals.filter((s) => s.direction !== "neutral");
	if (active.length === 0) return undefined;
	const rets = new Map<string, Map<string, number>>();
	const index = new Map<string, Map<string, number>>();
	const dates = new Map<string, string[]>();
	for (const [t, b] of Object.entries(bars)) {
		rets.set(t, dailyReturns(b));
		const ds = [...b].map((x) => x.date).sort();
		dates.set(t, ds);
		index.set(t, new Map(ds.map((d, i) => [d, i])));
	}
	const book = new Map<string, number[]>();
	for (const s of active) {
		const ds = dates.get(s.ticker);
		const ix = index.get(s.ticker);
		const r = rets.get(s.ticker);
		if (!ds || !ix || !r) continue;
		const i = ix.get(s.asOf);
		if (i === undefined) continue;
		for (let k = 1; k <= s.horizon; k++) {
			const d = ds[i + k];
			if (!d || d > until) break;
			const x = r.get(d);
			if (x === undefined) continue;
			const list = book.get(d) ?? [];
			list.push(dirSign(s) * x);
			book.set(d, list);
		}
	}
	if (book.size === 0) return undefined;
	const mr = dailyReturns(market);
	const days = [...mr.keys()].sort();
	const first = [...book.keys()].sort()[0] as string;
	const xs: number[] = [];
	const ys: number[] = [];
	for (const d of days) {
		if (d < first || d > until) continue;
		xs.push(mr.get(d) as number);
		ys.push(mean(book.get(d) ?? []));
	}
	const fit = olsHac(xs, ys);
	if (!fit) return undefined;
	const half = Math.floor(xs.length / 2);
	const h1 = olsHac(xs.slice(0, half), ys.slice(0, half));
	const h2 = olsHac(xs.slice(half), ys.slice(half));
	const halves: [number, number] = [
		Math.sign(h1?.alpha ?? 0),
		Math.sign(h2?.alpha ?? 0),
	];
	const status: Alpha["status"] =
		book.size < MIN_EXPOSED_DAYS
			? "INSUFFICIENT_EVIDENCE"
			: fit.tAlpha >= 2 && halves[0] > 0 && halves[1] > 0
				? "RESIDUAL_EDGE"
				: Math.abs(fit.tAlpha) < 2 && fit.r2 >= 0.3
					? "BASELINE_EXPLAINED"
					: "RESIDUAL_FRAGILE";
	return {
		status,
		days: xs.length,
		exposedDays: book.size,
		alphaAnnual: fit.alpha * 252,
		tStat: fit.tAlpha,
		beta: fit.beta,
		r2: fit.r2,
		halves,
	};
}

const headToHead = (mine: readonly Signal[], arts: readonly Signal[]) => {
	const byEvent = new Map<string, Signal>();
	for (const a of arts)
		if (a.eventId && scored(a) && a.direction !== "neutral")
			byEvent.set(a.eventId, a);
	const pairs = mine.filter(
		(s) =>
			s.eventId &&
			scored(s) &&
			s.direction !== "neutral" &&
			byEvent.has(s.eventId),
	);
	if (pairs.length === 0) return undefined;
	return {
		n: pairs.length,
		method: rateOf(pairs).hitRate,
		articles: rateOf(
			pairs.map((s) => byEvent.get(s.eventId as string) as Signal),
		).hitRate,
	};
};

export function summarize(
	signals: readonly Signal[],
	tickers: readonly string[],
	bars: Readonly<Record<string, readonly PriceBar[]>>,
	market: readonly PriceBar[],
	until: string,
): MethodStats[] {
	const out: MethodStats[] = [];
	const scopes = [...tickers, "ALL"];
	for (const methodId of METHOD_IDS as readonly MethodId[]) {
		const ofMethod = signals.filter((s) => s.methodId === methodId);
		const horizons = [...new Set(ofMethod.map((s) => s.horizon))].sort(
			(a, b) => a - b,
		);
		for (const horizon of horizons) {
			for (const ticker of scopes) {
				const xs = ofMethod.filter(
					(s) =>
						s.horizon === horizon && (ticker === "ALL" || s.ticker === ticker),
				);
				if (xs.length === 0) continue;
				const opinions = xs.filter((s) => s.direction !== "neutral");
				const byRegime: Record<string, Rate> = {};
				for (const r of new Set(
					opinions.map((s) => s.regime).filter((r) => r !== undefined),
				)) {
					byRegime[r as string] = rateOf(
						opinions.filter((s) => s.regime === r),
					);
				}
				const pm = opinions.flatMap((s) =>
					s.outcome?.postmortem ? [s.outcome.postmortem] : [],
				);
				const arts = signals.filter(
					(s) =>
						s.methodId === "articles" &&
						s.horizon === horizon &&
						(ticker === "ALL" || s.ticker === ticker),
				);
				const h2h =
					methodId === "articles" ? undefined : headToHead(opinions, arts);
				const scopeBars =
					ticker === "ALL" ? bars : { [ticker]: bars[ticker] ?? [] };
				const alpha = alphaOf(opinions, scopeBars, market, until);
				out.push({
					methodId,
					ticker,
					horizon,
					signals: xs.length,
					opinions: opinions.length,
					pending: opinions.filter((s) => s.verdict === "pending").length,
					rate: rateOf(opinions),
					byRegime,
					...(h2h ? { headToHead: h2h } : {}),
					...(alpha ? { alpha } : {}),
					...(pm.length
						? {
								postmortem: {
									truePositive: pm.filter((p) => p === "true_positive").length,
									falsePositive: pm.filter((p) => p === "false_positive")
										.length,
									regimeMismatch: pm.filter((p) => p === "regime_mismatch")
										.length,
								},
							}
						: {}),
				});
			}
		}
	}
	return out;
}

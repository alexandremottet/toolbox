import { COMMON_HORIZONS, type NewsFailure } from "@toolbox/b-analysis-core";
import { alignBars, fitAt } from "@toolbox/b-analysis-quant";
import { type Draft, type Prepared, loc } from "./types";

// news-reaction-failure-analyzer scripts/reaction_math.py
export const RESPONSE_Z = 0.5;
export const DRIFT_Z = 1.45;
export const MIN_CLUSTERS = 3;
export const WINDOW = 3;

interface Item {
	eventId: string;
	i: number;
	date: string;
	z3: number;
}

export const quarterOf = (date: string): string =>
	`${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`;

/** Windows [i, i+2] that share a session collapse into one cluster; its z3 is the earliest member's. */
export function clusterItems(
	items: readonly Item[],
): { first: Item; members: Item[] }[] {
	const sorted = [...items].sort((a, b) => a.i - b.i);
	const out: { first: Item; members: Item[]; end: number }[] = [];
	for (const it of sorted) {
		const last = out[out.length - 1];
		if (last && it.i <= last.end) {
			last.members.push(it);
			last.end = Math.max(last.end, it.i + WINDOW - 1);
		} else out.push({ first: it, members: [it], end: it.i + WINDOW - 1 });
	}
	return out;
}

export function verdictOf(
	n: number,
	drift: number,
	responded: number,
): Pick<NewsFailure, "verdict" | "reason"> {
	if (n < MIN_CLUSTERS)
		return {
			verdict: "INSUFFICIENT_EVIDENCE",
			reason: "insufficient_relevant_events",
		};
	if (drift <= -DRIFT_Z && responded <= 0.25) return { verdict: "CONFIRMED" };
	if (drift >= DRIFT_Z || responded >= 0.5)
		return { verdict: "NOT_CONFIRMED", reason: "market_rewarded_news" };
	return { verdict: "NOT_CONFIRMED", reason: "mixed_reactions" };
}

/** Per quarter and news direction: did the price significantly ignore the news Claude marked up (or down)? */
export function newsFailures(
	input: Prepared,
	marketBars: Prepared["sorted"],
): NewsFailure[] {
	const a = alignBars(input.sorted, marketBars);
	const groups = new Map<string, Item[]>();
	for (const e of input.events) {
		const s = e.reaction?.sessionDate;
		if (!s || e.expectedImpact === "neutral") continue;
		const i = a.dates.indexOf(s);
		if (i < 1 || i + WINDOW - 1 >= a.dates.length) continue;
		const model = fitAt(a, i, s);
		if (!(model.residualStd > 0)) continue;
		let ar = 0;
		for (let k = i; k < i + WINDOW; k++) {
			const rs = a.rs[k];
			const rm = a.rm[k];
			if (rs !== undefined && rm !== undefined)
				ar += rs - model.alpha - model.beta * rm;
		}
		const sign = e.expectedImpact === "up" ? 1 : -1;
		const key = `${quarterOf(s)}|${e.expectedImpact}`;
		const list = groups.get(key) ?? [];
		list.push({
			eventId: e.id,
			i,
			date: s,
			z3: (sign * ar) / (model.residualStd * Math.sqrt(WINDOW)),
		});
		groups.set(key, list);
	}
	const out: NewsFailure[] = [];
	for (const [key, items] of groups) {
		const [period, dir] = key.split("|") as [string, "up" | "down"];
		const clusters = clusterItems(items);
		const n = clusters.length;
		const zs = clusters.map((c) => c.first.z3);
		const meanZ = n ? zs.reduce((s, z) => s + z, 0) / n : 0;
		const drift = Math.sqrt(n) * meanZ;
		const responded = n ? zs.filter((z) => z >= RESPONSE_Z).length / n : 0;
		const v = verdictOf(n, drift, responded);
		const actualReaction: NewsFailure["actualReaction"] =
			n === 0
				? "NO_DATA"
				: v.verdict === "CONFIRMED"
					? dir === "up"
						? "FAILED_TO_RALLY"
						: "FAILED_TO_SELL_OFF"
					: drift >= DRIFT_Z
						? dir === "up"
							? "RALLIED"
							: "SOLD_OFF"
						: "MIXED_REACTION";
		out.push({
			ticker: input.stock.ticker,
			period,
			newsDirection: dir,
			...v,
			actualReaction,
			n,
			driftStat: drift,
			respondedRatio: responded,
			clusters: clusters.map((c) => ({
				date: c.first.date,
				eventIds: c.members.map((m) => m.eventId),
				z3: c.first.z3,
			})),
		});
	}
	return out.sort((x, y) =>
		x.period < y.period
			? -1
			: x.period > y.period
				? 1
				: x.newsDirection < y.newsDirection
					? -1
					: 1,
	);
}

/** A confirmed failure is a contrarian tell: bet against the news, once the last window is known. */
export const newsFailureSignals = (
	input: Prepared,
	failures: readonly NewsFailure[],
): Draft[] => {
	const out: Draft[] = [];
	for (const f of failures) {
		if (f.verdict !== "CONFIRMED") continue;
		const last = f.clusters[f.clusters.length - 1];
		if (!last) continue;
		const i = input.dates.indexOf(last.date) + WINDOW - 1;
		const asOf = input.dates[i];
		if (!asOf) continue;
		const up = f.newsDirection === "up";
		for (const horizon of COMMON_HORIZONS) {
			out.push({
				methodId: "news_failure",
				ticker: f.ticker,
				asOf,
				start: "after",
				direction: up ? "down" : "up",
				horizon,
				strength: Math.round(Math.min(100, Math.abs(f.driftStat ?? 0) * 30)),
				label: f.actualReaction,
				rationale: loc(
					`${f.period}: ${f.n} ${up ? "good" : "bad"} news clusters, drift ${(f.driftStat ?? 0).toFixed(2)} → ${f.actualReaction}.`,
					`${f.period} : ${f.n} groupes de ${up ? "bonnes" : "mauvaises"} nouvelles, dérive ${(f.driftStat ?? 0).toFixed(2).replace(".", ",")} → ${f.actualReaction}.`,
				),
				eventId: last.eventIds[0] as string,
			});
		}
	}
	return out;
};

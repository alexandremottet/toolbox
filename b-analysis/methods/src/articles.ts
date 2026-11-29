import { COMMON_HORIZONS, type Prediction } from "@toolbox/b-analysis-core";
import { reactionSession } from "@toolbox/b-analysis-quant";
import { type Draft, type Method, type Prepared, loc, marketOf } from "./types";

/**
 * Your technique, unchanged: the predictions the analyzer extracted from articles. Predictions
 * about the same event (or published for the same session) are pooled into one call, weighted
 * by confidence; a tie gives no call.
 */
export const articles: Method = {
	id: "articles",
	draft(input: Prepared): Draft[] {
		const { dates } = input;
		if (dates.length < 2) return [];
		const market = marketOf(input);
		const groups = new Map<
			string,
			{ asOf: string; eventId?: string; ps: Prediction[] }
		>();
		for (const p of input.predictions) {
			if (p.direction === "neutral") continue;
			let session: string;
			try {
				session = reactionSession(p.source.publishedAt, market, dates);
			} catch {
				continue;
			}
			const i = dates.indexOf(session);
			if (i < 1) continue;
			const asOf = dates[i - 1] as string;
			const key = p.eventId ?? `s:${session}`;
			const g = groups.get(key) ?? {
				asOf,
				...(p.eventId ? { eventId: p.eventId } : {}),
				ps: [],
			};
			if (asOf > g.asOf) g.asOf = asOf;
			g.ps.push(p);
			groups.set(key, g);
		}
		const out: Draft[] = [];
		for (const g of groups.values()) {
			const score = g.ps.reduce(
				(s, p) => s + (p.direction === "up" ? 1 : -1) * p.confidence,
				0,
			);
			if (score === 0) continue;
			const direction = score > 0 ? "up" : "down";
			const publishers = new Set(g.ps.map((p) => p.source.publisher));
			const agree = g.ps.filter((p) => p.direction === direction).length;
			const word = direction === "up" ? ["up", "hausse"] : ["down", "baisse"];
			for (const horizon of COMMON_HORIZONS) {
				out.push({
					methodId: "articles",
					ticker: input.stock.ticker,
					asOf: g.asOf,
					start: "before",
					direction,
					horizon,
					strength: Math.round(
						(100 * Math.abs(score)) /
							g.ps.reduce((s, p) => s + p.confidence, 0),
					),
					label: `${agree}/${g.ps.length}`,
					rationale: loc(
						`${agree} of ${g.ps.length} predictions (${publishers.size} publishers) said ${word[0]}.`,
						`${agree} prévisions sur ${g.ps.length} (${publishers.size} éditeurs) disaient ${word[1]}.`,
					),
					...(g.eventId ? { eventId: g.eventId } : {}),
				});
			}
		}
		return out;
	},
};

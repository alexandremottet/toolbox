import type { Bundle } from "@toolbox/b-analysis-collector";
import { type Event, type Trend, loc, trendId } from "@toolbox/b-analysis-core";
import { segmentTrends } from "@toolbox/b-analysis-quant";
import type { LlmSession } from "../llm/session";
import {
	type TrendInput,
	TrendOutputSchema,
	trendPrompt,
	trendSystem,
} from "../prompts";

export const MAX_DRIVERS = 10;
const REASON_DRIVERS = 5;

const absCar = (e: Event) => Math.abs(e.reaction?.car ?? 0);

export const buildTrends = async (args: {
	bundle: Bundle;
	events: Event[];
	existing: Trend[];
	llm: LlmSession;
	warn: (m: string) => void;
}): Promise<Trend[]> => {
	const { bundle, events, existing, llm, warn } = args;
	const ticker = bundle.stock.ticker;
	const segments = segmentTrends(bundle.prices).filter(
		(s) => s.end >= bundle.range.from,
	);
	const fresh = await Promise.all(
		segments.map(async (s): Promise<Trend> => {
			const inside = events
				.filter((e) => e.date >= s.start && e.date <= s.end)
				.sort((a, b) => absCar(b) - absCar(a) || a.date.localeCompare(b.date))
				.slice(0, MAX_DRIVERS);
			const pct = (s.changePct * 100).toFixed(1);
			let reason = loc(
				`No single event explains this ${s.direction === "up" ? "rise" : "decline"} of ${pct}%.`,
				`Aucun événement isolé n’explique cette ${s.direction === "up" ? "hausse" : "baisse"} de ${pct.replace(".", ",")} %.`,
			);
			if (inside.length > 0) {
				const input: TrendInput = {
					ticker,
					start: s.start,
					end: s.end,
					direction: s.direction,
					changePct: s.changePct,
					drivers: inside.slice(0, REASON_DRIVERS).map((e) => ({
						date: e.date,
						category: e.category,
						title: e.title.en,
						summary: e.summary.en,
					})),
				};
				try {
					reason = (
						await llm.run({
							system: trendSystem(),
							prompt: trendPrompt(input),
							schema: TrendOutputSchema,
							maxTokens: 1024,
							task: "trend",
							input,
						})
					).value.reason;
				} catch (e) {
					warn(
						`trend ${s.start}: ${e instanceof Error ? e.message : String(e)}`,
					);
				}
			}
			return {
				id: trendId(ticker, s.start, s.direction),
				ticker,
				start: s.start,
				end: s.end,
				direction: s.direction,
				changePct: s.changePct,
				maxDrawdownPct: s.maxDrawdownPct,
				drivers: inside.map((e) => e.id),
				reason,
			};
		}),
	);
	const firstStart = fresh[0]?.start ?? bundle.range.from;
	const kept = existing.filter(
		(t) => t.end < firstStart && t.end < bundle.range.from,
	);
	return [...kept, ...fresh];
};

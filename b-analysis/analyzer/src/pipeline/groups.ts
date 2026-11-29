import type { Event, SharedTrend, Trend } from "@toolbox/b-analysis-core";
import { type DriverEvent, sharedTrends } from "@toolbox/b-analysis-quant";
import type { DictionaryWriter } from "@toolbox/b-analysis-store";
import type { LlmSession } from "../llm/session";
import {
	type SharedInput,
	SharedOutputSchema,
	sharedPrompt,
	sharedSystem,
} from "../prompts";

/** Recomputes a group's shared trends, with one short LLM call per shared trend for commonReason. */
export const recomputeGroup = async (
	store: DictionaryWriter,
	groupId: string,
	llm: LlmSession,
	warn: (m: string) => void,
): Promise<number> => {
	const group = await store.group(groupId);
	if (!group) return 0;
	const trends = new Map<string, Trend[]>();
	const events = new Map<string, Event[]>();
	for (const m of group.members) {
		trends.set(m, await store.trends(m));
		events.set(m, await store.events(m));
	}
	if (![...trends.values()].some((t) => t.length > 0)) return 0;
	const drivers = new Map<string, DriverEvent[]>(
		[...events].map(([m, es]) => [
			m,
			es.map((e) => ({
				id: e.id,
				date: e.date,
				category: e.category,
				title: e.title,
			})),
		]),
	);
	const shared = sharedTrends(group, trends, drivers);
	const byId = new Map([...events.values()].flat().map((e) => [e.id, e]));
	const tickerOfTrend = new Map(
		[...trends.values()].flat().map((t) => [t.id, t.ticker]),
	);
	const out = await Promise.all(
		shared.map(async (s): Promise<SharedTrend> => {
			const input: SharedInput = {
				group: group.id,
				start: s.start,
				end: s.end,
				direction: s.direction,
				tickers: [
					...new Set(s.trendIds.map((id) => tickerOfTrend.get(id) ?? "")),
				]
					.filter(Boolean)
					.sort(),
				events: s.eventIds.flatMap((id) => {
					const e = byId.get(id);
					return e
						? [
								{
									ticker: e.tickers[0] ?? "",
									date: e.date,
									category: e.category,
									title: e.title.en,
								},
							]
						: [];
				}),
			};
			try {
				const r = await llm.run({
					system: sharedSystem(),
					prompt: sharedPrompt(input),
					schema: SharedOutputSchema,
					maxTokens: 512,
					task: "shared",
					input,
				});
				return { ...s, commonReason: r.value.commonReason };
			} catch (e) {
				warn(
					`group ${group.id} ${s.start}: ${e instanceof Error ? e.message : String(e)}`,
				);
				return s;
			}
		}),
	);
	await store.setSharedTrends(group.id, out);
	return out.length;
};

import type { DictionaryWriter } from "@toolbox/b-analysis-store";
import { createLlmSession } from "./llm/session";
import type { Llm } from "./llm/types";
import { recomputeGroup } from "./pipeline/groups";

export interface AnalyzeGroupsReport {
	groups: number;
	sharedTrends: number;
	llmCalls: number;
	llmCacheHits: number;
	warnings: string[];
}

/** Recomputes the shared trends of every group whose members have trends. */
export const analyzeGroups = async (
	store: DictionaryWriter,
	llm: Llm,
	opts: {
		cacheDir?: string;
		reanalyze?: boolean;
		log?: (msg: string) => void;
	} = {},
): Promise<AnalyzeGroupsReport> => {
	const session = createLlmSession(llm, {
		cacheDir: opts.cacheDir,
		reanalyze: opts.reanalyze,
	});
	const warnings: string[] = [];
	const warn = (m: string) => {
		warnings.push(m);
		opts.log?.(`warning: ${m}`);
	};
	let groups = 0;
	let sharedTrends = 0;
	for (const g of (await store.index()).groups) {
		const n = await recomputeGroup(store, g.id, session, warn);
		groups++;
		sharedTrends += n;
		opts.log?.(`group ${g.id}: ${n} shared trends`);
	}
	return {
		groups,
		sharedTrends,
		llmCalls: session.stats.calls,
		llmCacheHits: session.stats.cacheHits,
		warnings,
	};
};

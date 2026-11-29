import type { Bundle, DateWindow } from "@toolbox/b-analysis-collector";
import type { DictionaryWriter } from "@toolbox/b-analysis-store";
import type { Llm } from "./llm/types";

export interface AnalyzeReport {
	ticker: string;
	moves: number;
	events: { added: number; updated: number };
	predictions: { added: number; updated: number; scored: number };
	trends: number;
	sharedTrends: number;
	llmCalls: number;
	llmCacheHits: number;
	fmpCalls: number;
	warnings: string[];
}

export interface AnalyzeDeps {
	llm: Llm;
	store: DictionaryWriter;
	/** last day of data the scoring may use (YYYY-MM-DD) */
	asOf: string;
	/** cache root (`$DATA_PATH/cache`); LLM answers go to `<cacheDir>/llm/` */
	cacheDir: string;
	reanalyze?: boolean;
	log?: (msg: string) => void;
	/** recompute the shared trends of the stock's groups (default true) */
	groups?: boolean;
	now?: () => Date;
}

export type CollectFn = (
	stock: Bundle["stock"],
	range: DateWindow,
	windows?: DateWindow[],
) => Promise<Bundle>;

export interface AnalyzeStockDeps extends AnalyzeDeps {
	collect: CollectFn;
}

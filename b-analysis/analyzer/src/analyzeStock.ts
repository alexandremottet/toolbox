import type { DateWindow } from "@toolbox/b-analysis-collector";
import type { Bundle } from "@toolbox/b-analysis-collector";
import { analyze, fmpCallsOf } from "./analyze";
import { eventWindows, planEvents } from "./pipeline/plan";
import type { AnalyzeReport, AnalyzeStockDeps } from "./types";

/**
 * Two-pass run for one stock: pass 1 collects without windows to find the sessions to explain,
 * pass 2 collects again with [session-3d, session+2d] windows (GDELT, article bodies, filing
 * texts), then analyzes and appends a run log.
 */
export const analyzeStock = async (
	stock: Bundle["stock"],
	range: DateWindow,
	deps: AnalyzeStockDeps,
): Promise<AnalyzeReport> => {
	const log = deps.log ?? (() => {});
	const now = deps.now ?? (() => new Date());
	log(`${stock.ticker}: pass 1 ${range.from} → ${range.to}`);
	const first = await deps.collect(stock, range);
	const windows = eventWindows(planEvents(first, deps.asOf));
	let bundle = first;
	if (first.needsWindows && windows.length > 0) {
		log(`${stock.ticker}: pass 2 with ${windows.length} windows`);
		bundle = await deps.collect(stock, range, windows);
	}
	const report = await analyze(bundle, deps);
	const fmpCalls =
		fmpCallsOf(first) + (bundle === first ? 0 : fmpCallsOf(bundle));
	const warnings = [...new Set([...bundle.warnings, ...report.warnings])];
	const full: AnalyzeReport = { ...report, fmpCalls, warnings };
	await deps.store.appendRun({
		ticker: stock.ticker,
		at: now().toISOString(),
		from: range.from,
		to: range.to,
		moves: full.moves,
		events: full.events,
		predictions: full.predictions,
		llmCalls: full.llmCalls,
		llmCacheHits: full.llmCacheHits,
		fmpCalls,
		warnings,
	});
	return full;
};

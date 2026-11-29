import {
	type AnalyzeReport,
	type CollectFn,
	analyzeStock,
} from "@toolbox/b-analysis-analyzer";
import {
	type Bundle,
	type DateWindow,
	collect,
} from "@toolbox/b-analysis-collector";
import type { Stock } from "@toolbox/b-analysis-core";
import { FmpAuthError, FmpBudgetError } from "@toolbox/b-analysis-fmp";
import pc from "picocolors";
import type { Ctx } from "./context";
import { table } from "./table";

export class QualityError extends Error {
	constructor(
		readonly ticker: string,
		readonly errors: string[],
	) {
		super(`${ticker}: data quality errors, not analyzed`);
		this.name = "QualityError";
	}
}

export type Job = { stock: Stock; range: DateWindow };

export type Row = {
	ticker: string;
	report?: AnalyzeReport;
	fmpCalls: number;
	fmpCached: number;
	warnings: string[];
	errors: string[];
};

export type Outcome = {
	rows: Row[];
	budgetHit?: FmpBudgetError;
	failed: boolean;
};

export const budgetMessage = (e: FmpBudgetError) =>
	`Daily FMP limit reached (${e.limit}). Re-run tomorrow; everything fetched so far is cached.`;

/** pass-1/pass-2 collect with every dependency from the config, counting FMP calls */
export const collectFor = (
	ctx: Ctx,
	tally: { calls: number; cached: number },
): CollectFn => {
	const { config, fmp } = ctx;
	return async (stock, range, windows) => {
		const before = (await fmp.client.budget()).calls;
		const requests = fmp.usage.requests;
		const bundle = await collect(stock, range, {
			fmp: fmp.client,
			cacheDir: config.cachePath,
			offline: config.offline,
			articleBody: config.articleBody,
			minFmpWords: config.minFmpWords,
			...(config.secUserAgent ? { secUserAgent: config.secUserAgent } : {}),
			...(windows ? { windows } : {}),
			...(ctx.fetch ? { fetch: ctx.fetch } : {}),
			...(ctx.sleep ? { sleep: ctx.sleep } : {}),
			now: ctx.now,
		});
		if (fmp.usage.fatal) throw fmp.usage.fatal;
		const calls = (await fmp.client.budget()).calls - before;
		tally.calls += calls;
		tally.cached += Math.max(0, fmp.usage.requests - requests - calls);
		if (bundle.quality.errors.length > 0)
			throw new QualityError(stock.ticker, bundle.quality.errors);
		return Object.assign(bundle, { fmpCalls: calls }) as Bundle;
	};
};

export const runJobs = async (
	ctx: Ctx,
	jobs: Job[],
	opts: { reanalyze?: boolean } = {},
): Promise<Outcome> => {
	const rows: Row[] = [];
	for (const { stock, range } of jobs) {
		const tally = { calls: 0, cached: 0 };
		ctx.log(`${stock.ticker}: ${range.from} → ${range.to}`);
		try {
			const report = await analyzeStock(stock, range, {
				collect: collectFor(ctx, tally),
				llm: ctx.llm(),
				store: ctx.store,
				asOf: ctx.today,
				cacheDir: ctx.config.cachePath,
				reanalyze: opts.reanalyze ?? false,
				log: ctx.log,
				now: ctx.now,
			});
			rows.push({
				ticker: stock.ticker,
				report,
				fmpCalls: tally.calls,
				fmpCached: tally.cached,
				warnings: report.warnings,
				errors: [],
			});
		} catch (e) {
			const fmpUse = {
				fmpCalls: tally.calls,
				fmpCached: tally.cached,
				warnings: [],
			};
			if (e instanceof FmpBudgetError) {
				rows.push({ ticker: stock.ticker, ...fmpUse, errors: [] });
				return {
					rows,
					budgetHit: e,
					failed: rows.some((r) => r.errors.length > 0),
				};
			}
			if (e instanceof FmpAuthError) throw e;
			const errors =
				e instanceof QualityError
					? e.errors
					: [`${stock.ticker}: ${errorText(e)}`];
			rows.push({ ticker: stock.ticker, ...fmpUse, errors });
		}
	}
	return { rows, failed: rows.some((r) => r.errors.length > 0) };
};

export const errorText = (e: unknown): string =>
	e instanceof Error ? e.message : String(e);

/** The end-of-command table, then warnings and errors. Returns the exit code. */
export const printOutcome = (ctx: Ctx, outcome: Outcome): number => {
	ctx.stopSpinner();
	const { io } = ctx;
	if (outcome.rows.length > 0) {
		const head = [
			"stock",
			"moves",
			"events +/~",
			"predictions +/~/scored",
			"LLM (cached)",
			"FMP (cached)",
			"warnings",
		];
		const rows = outcome.rows.map((r) => {
			const rep = r.report;
			return [
				r.errors.length > 0
					? pc.red(r.ticker)
					: rep
						? r.ticker
						: pc.yellow(r.ticker),
				rep ? String(rep.moves) : "-",
				rep ? `+${rep.events.added} ~${rep.events.updated}` : "-",
				rep
					? `+${rep.predictions.added} ~${rep.predictions.updated} ${rep.predictions.scored}`
					: "-",
				rep ? `${rep.llmCalls} (${rep.llmCacheHits})` : "-",
				`${r.fmpCalls} (${r.fmpCached})`,
				String(r.warnings.length),
			];
		});
		io.out(`\n${table(head, rows)}\n`);
	}
	printWarnings(ctx, outcome.rows);
	if (outcome.budgetHit)
		io.err(`\n${pc.yellow(budgetMessage(outcome.budgetHit))}\n`);
	return outcome.failed ? 1 : 0;
};

const PLAN_REFUSAL =
	/not included in the FMP plan \(([^)]+)\)|FMP plan does not include ([^\s:]+)/;

export const printWarnings = (
	ctx: Ctx,
	rows: { ticker: string; warnings: string[]; errors: string[] }[],
) => {
	const { io } = ctx;
	const refused = new Set<string>();
	const lines: string[] = [];
	for (const r of rows) {
		for (const w of r.warnings) {
			const m = PLAN_REFUSAL.exec(w);
			if (m) refused.add(m[1] ?? m[2] ?? w);
			else lines.push(`  ${pc.yellow("!")} ${r.ticker}: ${w}`);
		}
	}
	if (refused.size > 0)
		io.err(
			`\n${pc.dim(`Not on your FMP plan (skipped): ${[...refused].sort().join(", ")}`)}\n`,
		);
	if (lines.length > 0)
		io.err(`\n${pc.yellow("Warnings")}\n${lines.join("\n")}\n`);
	const failed = rows.filter((r) => r.errors.length > 0);
	if (failed.length > 0) {
		io.err(`\n${pc.red("Errors (stock not analyzed)")}\n`);
		for (const r of failed)
			for (const e of r.errors) io.err(`  ${pc.red("✗")} ${e}\n`);
	}
};

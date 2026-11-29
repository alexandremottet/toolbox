import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
	FmpAuthError,
	FmpBudgetError,
	type FmpClient,
	FmpPlanError,
} from "@toolbox/b-analysis-fmp";
import pc from "picocolors";
import type { Ctx, Exec } from "../context";
import { addDays } from "../dates";
import type { ProbeOpts } from "../program";
import { budgetMessage, errorText } from "../run";
import { table } from "../table";

type Check = {
	endpoint: string;
	symbol: string;
	call: (fmp: FmpClient) => Promise<unknown>;
};

const checks = (symbol: string, today: string): Check[] => {
	const recent = addDays(today, -10);
	return [
		{ endpoint: "profile", symbol, call: (f) => f.profile(symbol) },
		{
			endpoint: "historical-price-eod/dividend-adjusted",
			symbol,
			call: (f) => f.dailyPrices(symbol, recent, today),
		},
		{
			endpoint: "historical-price-eod/dividend-adjusted",
			symbol: "SPY",
			call: (f) => f.dailyPrices("SPY", recent, today),
		},
		{
			endpoint: "historical-price-eod/full",
			symbol: "^GSPC",
			call: (f) => f.dailyPrices("^GSPC", recent, today),
		},
		{ endpoint: "splits", symbol, call: (f) => f.splits(symbol) },
		{ endpoint: "earnings", symbol, call: (f) => f.earnings(symbol) },
		{
			endpoint: "analyst-estimates",
			symbol,
			call: (f) => f.analystEstimates(symbol, "annual"),
		},
		{
			endpoint: "grades-historical",
			symbol,
			call: (f) => f.gradesHistorical(symbol),
		},
		{
			endpoint: "price-target-news",
			symbol,
			call: (f) => f.priceTargetNews(symbol),
		},
		{
			endpoint: "news/stock",
			symbol,
			call: (f) => f.stockNews(symbol, addDays(today, -3), today),
		},
		{
			endpoint: "news/press-releases",
			symbol,
			call: (f) => f.pressReleases(symbol, addDays(today, -3), today),
		},
		{
			endpoint: "fmp-articles",
			symbol: "-",
			call: (f) => f.crawlFmpArticles(today),
		},
		{
			endpoint: "economic-calendar",
			symbol: "-",
			call: (f) => f.economicCalendar(addDays(today, -3), today),
		},
	];
};

const defaultExec: Exec = async (cmd, args) =>
	(await promisify(execFile)(cmd, args, { timeout: 15_000 })).stdout;

export const probe = async (ctx: Ctx, o: ProbeOpts): Promise<number> => {
	const { io, config } = ctx;
	const fmp = ctx.fmp.client;
	let code = 0;
	const symbol =
		o.symbol ?? (await ctx.store.index()).stocks[0]?.fmpSymbol ?? "AAPL";

	if (!config.fmpApiKey && !config.offline) {
		io.err(
			`${pc.red("✗")} FMP_API_KEY is not set (put it in .env at the repo root)\n`,
		);
		code = 1;
	} else {
		const rows: string[][] = [];
		for (const c of checks(symbol, ctx.today)) {
			ctx.log(`probe ${c.endpoint} ${c.symbol}`);
			const before = (await fmp.budget()).calls;
			let status: string;
			try {
				await c.call(fmp);
				status = pc.green("free");
			} catch (e) {
				if (e instanceof FmpBudgetError) {
					ctx.stopSpinner();
					io.err(`${pc.yellow(budgetMessage(e))}\n`);
					break;
				}
				if (e instanceof FmpAuthError) {
					ctx.stopSpinner();
					io.err(`${pc.red("✗")} ${e.message}\n`);
					return 1;
				}
				status =
					e instanceof FmpPlanError
						? pc.yellow("blocked")
						: pc.red(errorText(e));
			}
			const spent = (await fmp.budget()).calls - before;
			rows.push([
				c.endpoint,
				c.symbol,
				status,
				spent === 0 ? "cached" : String(spent),
			]);
		}
		ctx.stopSpinner();
		io.out(`${table(["endpoint", "symbol", "status", "calls"], rows)}\n`);
	}

	const b = await fmp.budget();
	io.out(
		`FMP budget today (${b.date} UTC): ${b.calls}/${b.limit} used, ${b.limit - b.calls} left\n`,
	);

	if (config.llm === "claude-cli") {
		try {
			const v = await (ctx.exec ?? defaultExec)("claude", ["--version"]);
			io.out(`${pc.green("✓")} claude CLI: ${v.trim()}\n`);
		} catch {
			io.err(
				`${pc.red("✗")} BANA_LLM=claude-cli but \`claude --version\` failed: is it on PATH?\n`,
			);
			code = 1;
		}
	} else if (config.llm === "anthropic-api") {
		const ok = Boolean(config.anthropicApiKey);
		io.out(
			`${ok ? pc.green("✓") : pc.red("✗")} BANA_LLM=anthropic-api, ANTHROPIC_API_KEY ${ok ? "set" : "missing"}\n`,
		);
		if (!ok) code = 1;
	} else io.out(`${pc.dim("·")} BANA_LLM=${config.llm}\n`);

	if (config.secUserAgent)
		io.out(`${pc.green("✓")} SEC_USER_AGENT: ${config.secUserAgent}\n`);
	else
		io.err(
			`${pc.yellow("!")} SEC_USER_AGENT is not set: SEC filings are skipped (set "b-analysis you@example.com")\n`,
		);
	return code;
};

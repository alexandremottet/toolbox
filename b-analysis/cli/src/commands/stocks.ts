import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PricesFile, Stock } from "@toolbox/b-analysis-core";
import { FmpBudgetError, type FmpEarning } from "@toolbox/b-analysis-fmp";
import {
	type Actuals,
	MARKETS,
	type MarketSpec,
	scorePrediction,
} from "@toolbox/b-analysis-quant";
import { paths } from "@toolbox/b-analysis-store";
import pc from "picocolors";
import type { Ctx } from "../context";
import { UsageError, addDays, yearsBefore } from "../dates";
import { resolveStock } from "../defaults";
import type { AddOpts, RebuildOpts, UpdateOpts } from "../program";
import {
	type Job,
	budgetMessage,
	errorText,
	printOutcome,
	printWarnings,
	runJobs,
} from "../run";
import { table } from "../table";

const DEFAULT_YEARS = 5;
const RECHECK_DAYS = 30;

export const defaultFrom = (today: string) => yearsBefore(today, DEFAULT_YEARS);

export const initDictionary = async (ctx: Ctx): Promise<boolean> => {
	const path = join(ctx.storeRoot, paths.index());
	if (existsSync(path)) return false;
	await mkdir(ctx.storeRoot, { recursive: true });
	await writeFile(
		path,
		`${JSON.stringify({ version: 1, stocks: [], groups: [] }, null, 2)}\n`,
	);
	return true;
};

export const init = async (ctx: Ctx): Promise<number> => {
	const created = await initDictionary(ctx);
	ctx.io.out(
		created
			? `Created ${join(ctx.config.dictionaryPath, paths.index())}\n`
			: `Already there: ${join(ctx.config.dictionaryPath, paths.index())}\n`,
	);
	return 0;
};

export const selectStocks = async (
	ctx: Ctx,
	tickers: string[],
	all: boolean,
): Promise<Stock[]> => {
	const stocks = (await ctx.store.index()).stocks;
	if (all) return stocks;
	if (tickers.length === 0)
		throw new UsageError("name one or more tickers, or pass --all");
	return tickers.map((t) => {
		const s = stocks.find((x) => x.ticker === t);
		if (!s)
			throw new UsageError(`unknown stock ${t}: run \`bana add ${t}\` first`);
		return s;
	});
};

const checkRange = (from: string, to: string): { from: string; to: string } => {
	if (from > to) throw new UsageError(`--from ${from} is after --to ${to}`);
	return { from, to };
};

export const incrementalRange = (
	stock: Stock,
	o: Partial<UpdateOpts>,
	today: string,
) => {
	const to = o.to ?? today;
	const from =
		o.from ??
		(stock.lastAnalyzedAt
			? addDays(stock.lastAnalyzedAt.slice(0, 10), -RECHECK_DAYS)
			: (stock.analyzedFrom ?? defaultFrom(today)));
	return checkRange(from, to);
};

export const add = async (
	ctx: Ctx,
	input: string,
	o: AddOpts,
): Promise<number> => {
	await initDictionary(ctx);
	let stock: Stock;
	try {
		stock = await resolveStock(input, o, {
			fmp: ctx.fmp.client,
			today: ctx.today,
			note: ctx.note,
		});
	} catch (e) {
		if (e instanceof FmpBudgetError) {
			ctx.io.err(`${pc.yellow(budgetMessage(e))}\n`);
			return 0;
		}
		throw e;
	}
	const existing = await ctx.store.stock(stock.ticker);
	const from = o.from ?? existing?.analyzedFrom ?? defaultFrom(ctx.today);
	const merged: Stock = {
		...stock,
		...(existing
			? {
					groups: existing.groups,
					...(existing.lastAnalyzedAt
						? { lastAnalyzedAt: existing.lastAnalyzedAt }
						: {}),
				}
			: {}),
		// Remembered so that `update` resumes the requested range after an interrupted first run.
		analyzedFrom:
			existing?.analyzedFrom && existing.analyzedFrom < from
				? existing.analyzedFrom
				: from,
	};
	await ctx.store.upsertStock(merged);
	ctx.io.out(
		`${existing ? "Updated" : "Added"} ${merged.ticker} (${merged.fmpSymbol}, ${merged.exchange}, ${merged.currency}, ${merged.timezone}), benchmark ${merged.benchmark}${merged.sectorBenchmark ? `, sector ${merged.sectorBenchmark}` : ""}\n`,
	);
	const range =
		existing?.lastAnalyzedAt && !o.from
			? incrementalRange(merged, {}, ctx.today)
			: checkRange(from, ctx.today);
	return printOutcome(ctx, await runJobs(ctx, [{ stock: merged, range }]));
};

export const update = async (
	ctx: Ctx,
	tickers: string[],
	o: UpdateOpts,
): Promise<number> => {
	const stocks = await selectStocks(ctx, tickers, o.all);
	if (stocks.length === 0) {
		ctx.io.out("No stocks in the dictionary. Add one with `bana add NVDA`.\n");
		return 0;
	}
	const jobs: Job[] = stocks.map((stock) => ({
		stock,
		range: incrementalRange(stock, o, ctx.today),
	}));
	return printOutcome(ctx, await runJobs(ctx, jobs));
};

export const rebuild = async (
	ctx: Ctx,
	ticker: string,
	o: RebuildOpts,
): Promise<number> => {
	const [stock] = await selectStocks(ctx, [ticker], false);
	if (!stock) return 1;
	const range = checkRange(
		o.from ?? stock.analyzedFrom ?? defaultFrom(ctx.today),
		ctx.today,
	);
	return printOutcome(
		ctx,
		await runJobs(ctx, [{ stock, range }], { reanalyze: o.reanalyze }),
	);
};

const marketOf = (stock: Stock): MarketSpec =>
	Object.values(MARKETS).find((m) => m.tz === stock.timezone) ?? {
		tz: stock.timezone,
		open: "09:30",
		close: "16:00",
	};

const actualsFor = (
	earnings: FmpEarning[],
	published: string,
	horizonEnd: string,
): Actuals | undefined => {
	const near = earnings
		.filter((r) => r.date > published && typeof r.epsActual === "number")
		.sort(
			(a, b) =>
				Math.abs(Date.parse(a.date) - Date.parse(horizonEnd)) -
				Math.abs(Date.parse(b.date) - Date.parse(horizonEnd)),
		)[0];
	if (!near) return undefined;
	const out: Actuals = {};
	if (typeof near.epsActual === "number") out.eps = near.epsActual;
	if (typeof near.revenueActual === "number") out.revenue = near.revenueActual;
	if (typeof near.epsEstimated === "number")
		out.epsExpected = near.epsEstimated;
	if (typeof near.revenueEstimated === "number")
		out.revenueExpected = near.revenueEstimated;
	return out;
};

export const rescore = async (
	ctx: Ctx,
	tickers: string[],
	o: { all: boolean },
): Promise<number> => {
	const stocks = await selectStocks(ctx, tickers, o.all);
	const fmp = ctx.fmp.client;
	const rows: string[][] = [];
	const report: { ticker: string; warnings: string[]; errors: string[] }[] = [];
	let budget: FmpBudgetError | undefined;
	for (const stock of stocks) {
		const warnings: string[] = [];
		const errors: string[] = [];
		report.push({ ticker: stock.ticker, warnings, errors });
		const pending = (await ctx.store.predictions(stock.ticker)).filter(
			(p) => p.verdict === "pending",
		);
		if (pending.length === 0) {
			rows.push([stock.ticker, "0", "0", "0"]);
			continue;
		}
		const earliest = pending
			.map((p) => p.source.publishedAt.slice(0, 10))
			.sort()[0] as string;
		const from = yearsBefore(earliest, 1);
		ctx.log(`${stock.ticker}: prices ${from} → ${ctx.today}`);
		try {
			const [prices, market, earnings] = await Promise.all([
				fmp.dailyPrices(stock.fmpSymbol, from, ctx.today),
				fmp.dailyPrices(stock.benchmark, from, ctx.today),
				fmp.earnings(stock.fmpSymbol).catch((e: unknown) => {
					if (e instanceof FmpBudgetError) throw e;
					warnings.push(`earnings: ${errorText(e)}`);
					return [];
				}),
			]);
			const scored = pending.map((p) => {
				const published = p.source.publishedAt.slice(0, 10);
				try {
					return scorePrediction(
						p,
						prices,
						market,
						ctx.today,
						actualsFor(earnings, published, addDays(published, p.horizonDays)),
						{ market: marketOf(stock) },
					);
				} catch (e) {
					warnings.push(`score ${p.id}: ${errorText(e)}`);
					return p;
				}
			});
			const res = await ctx.store.upsertPredictions(stock.ticker, scored);
			const done = scored.filter((p) => p.verdict !== "pending").length;
			rows.push([
				stock.ticker,
				String(pending.length),
				String(done),
				String(res.updated),
			]);
		} catch (e) {
			if (e instanceof FmpBudgetError) {
				budget = e;
				break;
			}
			errors.push(`${stock.ticker}: ${errorText(e)}`);
		}
	}
	ctx.stopSpinner();
	ctx.io.out(
		`\n${table(["stock", "pending", "now scored", "updated"], rows)}\n`,
	);
	printWarnings(ctx, report);
	if (budget) ctx.io.err(`\n${pc.yellow(budgetMessage(budget))}\n`);
	return report.some((r) => r.errors.length > 0) ? 1 : 0;
};

export const pricesFileOf = (
	stock: Stock,
	bars: { date: string; adjClose: number; volume: number }[],
	market: { date: string; adjClose: number }[],
	existing: PricesFile | undefined,
): PricesFile => {
	const bench = new Map(market.map((b) => [b.date, b.adjClose]));
	const first = bars[0]?.date;
	const older =
		first && existing ? existing.points.filter((p) => p.date < first) : [];
	return {
		ticker: stock.ticker,
		benchmark: stock.benchmark,
		currency: stock.currency,
		points: [
			...older,
			...bars.map((b) => {
				const m = bench.get(b.date);
				return {
					date: b.date,
					close: b.adjClose,
					volume: b.volume,
					...(m !== undefined ? { benchmark: m } : {}),
				};
			}),
		],
	};
};

export const exportPrices = async (
	ctx: Ctx,
	tickers: string[],
): Promise<number> => {
	const stocks = await selectStocks(ctx, tickers, tickers.length === 0);
	const rows: string[][] = [];
	for (const stock of stocks) {
		const from = yearsBefore(stock.analyzedFrom ?? defaultFrom(ctx.today), 1);
		ctx.log(`${stock.ticker}: prices ${from} → ${ctx.today}`);
		try {
			const [bars, market] = await Promise.all([
				ctx.fmp.client.dailyPrices(stock.fmpSymbol, from, ctx.today),
				ctx.fmp.client.dailyPrices(stock.benchmark, from, ctx.today),
			]);
			const file = pricesFileOf(
				stock,
				bars,
				market,
				await ctx.store.prices(stock.ticker),
			);
			await ctx.store.writePrices(file);
			rows.push([
				stock.ticker,
				String(file.points.length),
				file.points[0]?.date ?? "-",
				file.points[file.points.length - 1]?.date ?? "-",
			]);
		} catch (e) {
			if (e instanceof FmpBudgetError) {
				ctx.stopSpinner();
				ctx.io.err(`${pc.yellow(budgetMessage(e))}\n`);
				return 0;
			}
			throw e;
		}
	}
	ctx.stopSpinner();
	ctx.io.out(`${table(["stock", "points", "first", "last"], rows)}\n`);
	return 0;
};

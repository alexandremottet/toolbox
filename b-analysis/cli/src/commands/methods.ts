import { createNet, createSecSource } from "@toolbox/b-analysis-collector";
import {
	type Event,
	METHOD_INFO,
	type MethodStats,
	type Stock,
} from "@toolbox/b-analysis-core";
import { FmpBudgetError } from "@toolbox/b-analysis-fmp";
import {
	type EarningsDate,
	type GradeRow,
	type StockInput,
	dedupeSessions,
	marketOf,
	runMethods,
} from "@toolbox/b-analysis-methods";
import {
	reactionSession,
	sessionFromEarningsTime,
	sortedBars,
} from "@toolbox/b-analysis-quant";
import pc from "picocolors";
import type { Ctx } from "../context";
import { yearsBefore } from "../dates";
import { budgetMessage, errorText, printWarnings } from "../run";
import { table } from "../table";
import { defaultFrom, selectStocks } from "./stocks";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Earnings reaction sessions: SEC 8-K item 2.02, FMP earnings rows, and earnings events. */
const earningsDates = async (
	ctx: Ctx,
	stock: Stock,
	dates: string[],
	events: Event[],
	from: string,
	warn: (m: string) => void,
): Promise<EarningsDate[]> => {
	const market = marketOf({ stock });
	const out: EarningsDate[] = [];
	const at = (fn: () => string) => {
		try {
			return fn();
		} catch {
			return undefined;
		}
	};
	if (ctx.config.secUserAgent) {
		const sec = createSecSource({
			net: createNet({
				cacheDir: ctx.config.cachePath,
				offline: ctx.config.offline,
				...(ctx.fetch ? { fetch: ctx.fetch } : {}),
				...(ctx.sleep ? { sleep: ctx.sleep } : {}),
				now: ctx.now,
			}),
			userAgent: ctx.config.secUserAgent,
			warn,
		});
		try {
			if (await sec.available(stock)) {
				for (const f of await sec.list(stock, from, ctx.today)) {
					if (!f.items?.includes("2.02")) continue;
					const s = at(() => reactionSession(f.publishedAt, market, dates));
					if (s) out.push({ session: s, source: "sec" });
				}
			}
		} catch (e) {
			warn(`sec_filing: ${errorText(e)}`);
		}
	} else
		warn(
			"SEC_USER_AGENT is not set: earnings dates come from FMP and the dictionary only",
		);
	try {
		for (const r of await ctx.fmp.client.earnings(stock.fmpSymbol)) {
			if (
				r.epsActual === undefined ||
				r.epsActual === null ||
				r.date > ctx.today
			)
				continue;
			const s = at(() =>
				sessionFromEarningsTime(r.date, r.time ?? "", dates, market),
			);
			if (s) out.push({ session: s, source: "fmp" });
		}
	} catch (e) {
		if (e instanceof FmpBudgetError) throw e;
		warn(`earnings: ${errorText(e)}`);
	}
	for (const e of events)
		if (e.category === "earnings" && e.reaction)
			out.push({ session: e.reaction.sessionDate, source: "event" });
	return dedupeSessions(out.filter((e) => dates.includes(e.session)));
};

const row = (s: MethodStats): string[] => {
	const r = s.rate;
	return [
		METHOD_INFO[s.methodId].name.en,
		String(s.horizon),
		`${s.opinions}/${s.signals}`,
		r.n ? `${pct(r.hitRate)} [${pct(r.ci[0])}-${pct(r.ci[1])}]` : "-",
		r.n ? pct(r.baseline) : "-",
		r.n ? `${r.edge >= 0 ? "+" : ""}${Math.round(r.edge * 100)}` : "-",
		s.headToHead
			? `${s.headToHead.n}: ${pct(s.headToHead.method)} vs ${pct(s.headToHead.articles)}`
			: "-",
		s.alpha ? `${s.alpha.status} t=${s.alpha.tStat.toFixed(1)}` : "-",
	];
};

/**
 * Runs every comparison method on all stocks (cohorts pool them) from the FMP cache, the SEC
 * cache and the dictionary. No LLM; at most a few FMP calls the first time (analyst grades).
 */
export const methods = async (ctx: Ctx, tickers: string[]): Promise<number> => {
	const stocks = await selectStocks(ctx, tickers, tickers.length === 0);
	if (stocks.length === 0) {
		ctx.io.err("No stocks in the dictionary yet.\n");
		return 1;
	}
	const fmp = ctx.fmp.client;
	const report: { ticker: string; warnings: string[]; errors: string[] }[] = [];
	const inputs: StockInput[] = [];
	const notes: Record<string, string[]> = {};
	const benchmark = stocks[0]?.benchmark ?? "SPY";
	const earliest = stocks
		.map((s) => s.analyzedFrom ?? defaultFrom(ctx.today))
		.sort()[0] as string;
	let market: Awaited<ReturnType<typeof fmp.dailyPrices>> = [];
	try {
		market = await fmp.dailyPrices(
			benchmark,
			yearsBefore(earliest, 1),
			ctx.today,
		);
		for (const stock of stocks) {
			const warnings: string[] = [];
			const errors: string[] = [];
			report.push({ ticker: stock.ticker, warnings, errors });
			const from = stock.analyzedFrom ?? defaultFrom(ctx.today);
			ctx.log(`${stock.ticker}: methods ${from} → ${ctx.today}`);
			try {
				if (stock.benchmark !== benchmark)
					warnings.push(
						`benchmark ${stock.benchmark} differs from ${benchmark}; ${benchmark} is used`,
					);
				const bars = sortedBars(
					await fmp.dailyPrices(
						stock.fmpSymbol,
						yearsBefore(from, 1),
						ctx.today,
					),
				);
				const dates = bars.map((b) => b.date);
				const events = await ctx.store.events(stock.ticker);
				const predictions = await ctx.store.predictions(stock.ticker);
				const earnings = await earningsDates(
					ctx,
					stock,
					dates,
					events,
					yearsBefore(from, 1),
					(m) => (warnings.includes(m) ? undefined : warnings.push(m)),
				);
				let grades: GradeRow[] = [];
				try {
					grades = (await fmp.gradesHistorical(stock.fmpSymbol)).map((g) => ({
						date: g.date,
						strongBuy: g.analystRatingsStrongBuy,
						buy: g.analystRatingsBuy,
						hold: g.analystRatingsHold,
						sell: g.analystRatingsSell,
						strongSell: g.analystRatingsStrongSell,
					}));
				} catch (e) {
					if (e instanceof FmpBudgetError) throw e;
					warnings.push(`grades-historical: ${errorText(e)}`);
				}
				const n = notes[stock.ticker] ?? [];
				n.push(
					`${earnings.length} earnings dates (${[...new Set(earnings.map((e) => e.source))].join(", ") || "none"})`,
				);
				if (grades.length === 0)
					n.push("no analyst grades: consensus method skipped");
				notes[stock.ticker] = n;
				inputs.push({ stock, bars, events, predictions, earnings, grades });
			} catch (e) {
				if (e instanceof FmpBudgetError) throw e;
				errors.push(`${stock.ticker}: ${errorText(e)}`);
			}
		}
	} catch (e) {
		if (e instanceof FmpBudgetError) {
			ctx.stopSpinner();
			ctx.io.err(`${pc.yellow(budgetMessage(e))}\n`);
			return 1;
		}
		throw e;
	}
	if (inputs.length === 0) {
		printWarnings(ctx, report);
		return 1;
	}

	const out = runMethods({
		stocks: inputs,
		market,
		benchmark,
		asOf: ctx.today,
		generatedAt: ctx.now().toISOString(),
		notes,
	});
	for (const f of out.files) await ctx.store.writeSignals(f);
	await ctx.store.writeMethods(out.summary);

	ctx.stopSpinner();
	const head = [
		"method",
		"h",
		"calls/signals",
		"hit rate [95% CI]",
		"base rate",
		"edge",
		"vs Articles (same events)",
		"alpha",
	];
	const all = out.summary.stats.filter((s) => s.ticker === "ALL");
	ctx.io.out(
		`\nAll stocks (${out.summary.tickers.join(", ")}), judged as of ${out.summary.asOf}\n`,
	);
	ctx.io.out(`${table(head, all.map(row))}\n`);
	const confirmed = out.files.flatMap((f) =>
		f.newsFailures.filter((x) => x.verdict === "CONFIRMED"),
	);
	if (confirmed.length)
		ctx.io.out(
			`\nNews-reaction failures: ${confirmed.map((c) => `${c.ticker} ${c.period} ${c.actualReaction}`).join(", ")}\n`,
		);
	printWarnings(ctx, report);
	return report.some((r) => r.errors.length > 0) ? 1 : 0;
};

import { VERDICTS } from "@toolbox/b-analysis-core";
import pc from "picocolors";
import type { Ctx } from "../context";
import { listFiles, sum } from "../files";
import { bytes, table } from "../table";

const VERDICT_MARK: Record<(typeof VERDICTS)[number], string> = {
	right: "✓",
	wrong: "✗",
	partly: "½",
	pending: "…",
	unscorable: "?",
};

export const status = async (ctx: Ctx): Promise<number> => {
	const index = await ctx.store.index();
	const { io } = ctx;
	io.out(`Dictionary: ${ctx.config.dictionaryPath}\n`);
	const fmpFiles = await listFiles(`${ctx.config.cachePath}/fmp`);
	const allCache = await listFiles(ctx.config.cachePath);
	const budget = await ctx.fmp.client.budget();

	if (index.stocks.length === 0) {
		io.out(`No stocks yet. Add one with ${pc.bold("bana add NVDA")}.\n`);
	} else {
		const runs = await ctx.store.runs();
		const rows: string[][] = [];
		for (const s of index.stocks) {
			const events = await ctx.store.events(s.ticker);
			const preds = await ctx.store.predictions(s.ticker);
			const verdicts = VERDICTS.map(
				(v) =>
					`${preds.filter((p) => p.verdict === v).length}${VERDICT_MARK[v]}`,
			).join(" ");
			const last = runs.filter((r) => r.ticker === s.ticker).at(-1);
			const cache = sum(
				fmpFiles
					.filter((f) => f.rel.split("/").includes(s.fmpSymbol))
					.map((f) => f.size),
			);
			rows.push([
				s.ticker,
				s.lastAnalyzedAt
					? `${s.analyzedFrom ?? "?"} → ${s.lastAnalyzedAt.slice(0, 10)}`
					: pc.yellow("not analyzed yet"),
				String(events.length),
				verdicts,
				last
					? `${last.at.slice(0, 16).replace("T", " ")} (${last.warnings.length} warn.)`
					: "-",
				bytes(cache),
			]);
		}
		io.out(
			`${table(["stock", "range", "events", "predictions ✓ ✗ ½ … ?", "last run", "FMP cache"], rows)}\n`,
		);
	}
	if (index.groups.length > 0)
		io.out(
			`Groups: ${index.groups.map((g) => `${g.id} (${g.members.join(" ")})`).join(", ")}\n`,
		);
	io.out(
		`Cache: ${bytes(sum(allCache.map((f) => f.size)))} in ${allCache.length} files · FMP today ${budget.calls}/${budget.limit} calls\n`,
	);
	return 0;
};

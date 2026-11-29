import { analyzeGroups } from "@toolbox/b-analysis-analyzer";
import pc from "picocolors";
import type { Ctx } from "../context";
import { UsageError } from "../dates";
import type { GroupCreateOpts } from "../program";
import { printWarnings } from "../run";
import { table } from "../table";
import { initDictionary } from "./stocks";

const GROUP_ID = /^[a-z0-9-]+$/;

const checkMembers = async (ctx: Ctx, tickers: string[]) => {
	const known = new Set((await ctx.store.index()).stocks.map((s) => s.ticker));
	const unknown = tickers.filter((t) => !known.has(t));
	if (unknown.length > 0)
		ctx.note(
			`not in the dictionary yet: ${unknown.join(", ")} (add them with \`bana add\`)`,
		);
};

const recompute = async (ctx: Ctx): Promise<number> => {
	ctx.log("recomputing shared trends");
	const r = await analyzeGroups(ctx.store, ctx.llm(), {
		cacheDir: ctx.config.cachePath,
		log: ctx.log,
	});
	ctx.stopSpinner();
	ctx.io.out(
		`${r.groups} group(s), ${r.sharedTrends} shared trend(s), LLM ${r.llmCalls} (${r.llmCacheHits} cached)\n`,
	);
	printWarnings(ctx, [{ ticker: "groups", warnings: r.warnings, errors: [] }]);
	return 0;
};

export const groupCreate = async (
	ctx: Ctx,
	id: string,
	tickers: string[],
	o: GroupCreateOpts,
): Promise<number> => {
	if (!GROUP_ID.test(id))
		throw new UsageError(`group id must be lowercase a-z, 0-9 or -: "${id}"`);
	await initDictionary(ctx);
	await checkMembers(ctx, tickers);
	const en = o.nameEn ?? id;
	await ctx.store.upsertGroup({
		id,
		name: { en, fr: o.nameFr ?? en },
		members: tickers,
	});
	ctx.io.out(`Group ${id}: ${tickers.join(", ")}\n`);
	return recompute(ctx);
};

const requireGroup = async (ctx: Ctx, id: string) => {
	const group = await ctx.store.group(id);
	if (!group)
		throw new UsageError(
			`unknown group ${id}: create it with \`bana group create\``,
		);
	return group;
};

export const groupAdd = async (
	ctx: Ctx,
	id: string,
	tickers: string[],
): Promise<number> => {
	const group = await requireGroup(ctx, id);
	await checkMembers(ctx, tickers);
	const members = [...new Set([...group.members, ...tickers])];
	await ctx.store.upsertGroup({ id, name: group.name, members });
	ctx.io.out(`Group ${id}: ${members.join(", ")}\n`);
	return recompute(ctx);
};

export const groupRemove = async (
	ctx: Ctx,
	id: string,
	tickers: string[],
): Promise<number> => {
	const group = await requireGroup(ctx, id);
	for (const t of tickers) {
		if (!group.members.includes(t)) ctx.note(`${t} is not in ${id}`);
		else await ctx.store.removeFromGroup(id, t);
	}
	const after = await requireGroup(ctx, id);
	ctx.io.out(`Group ${id}: ${after.members.join(", ") || pc.dim("(empty)")}\n`);
	return recompute(ctx);
};

export const groupList = async (ctx: Ctx): Promise<number> => {
	const refs = (await ctx.store.index()).groups;
	if (refs.length === 0) {
		ctx.io.out(
			"No groups yet. Create one with `bana group create <id> <tickers...>`.\n",
		);
		return 0;
	}
	const rows: string[][] = [];
	for (const ref of refs) {
		const g = await ctx.store.group(ref.id);
		rows.push([
			ref.id,
			ref.name.en,
			ref.name.fr,
			ref.members.join(" "),
			String(g?.sharedTrends.length ?? 0),
		]);
	}
	ctx.io.out(
		`${table(["id", "name (en)", "name (fr)", "members", "shared trends"], rows)}\n`,
	);
	return 0;
};

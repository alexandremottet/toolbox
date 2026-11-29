import { rm } from "node:fs/promises";
import type { Ctx } from "../context";
import { type FileInfo, listFiles, readJsonFile, sum } from "../files";
import { bytes, table } from "../table";

const YEAR_CHUNK = /^(\d{4})-01-01_\d{4}-12-31\.json$/;
const DAY_MS = 86_400_000;

type Kind = "immutable" | "mutable" | "other";
type Classified = FileInfo & { kind: Kind; fetchedAt?: string };

/**
 * A year chunk fetched after its year ended never changes; everything else in the FMP cache
 * (profiles, current-year chunks, plan refusals) is refreshed by TTL and can be pruned.
 * The fmp-articles crawl state and the budget file are left alone.
 */
const classify = async (f: FileInfo): Promise<Classified> => {
	if (f.rel === "_budget.json" || f.rel.startsWith("fmp-articles/"))
		return { ...f, kind: "other" };
	const entry = await readJsonFile(f.path);
	const fetchedAt =
		entry && typeof entry === "object" && "fetchedAt" in entry
			? entry.fetchedAt
			: undefined;
	if (typeof fetchedAt !== "string") return { ...f, kind: "other" };
	const year = YEAR_CHUNK.exec(f.rel.split("/").at(-1) ?? "")?.[1];
	const failed =
		typeof entry === "object" && entry !== null && "error" in entry;
	const kind: Kind =
		year && !failed && Number(fetchedAt.slice(0, 4)) > Number(year)
			? "immutable"
			: "mutable";
	return { ...f, kind, fetchedAt };
};

const fmpEntries = async (ctx: Ctx) =>
	Promise.all((await listFiles(`${ctx.config.cachePath}/fmp`)).map(classify));

export const cacheStats = async (ctx: Ctx): Promise<number> => {
	const all = await listFiles(ctx.config.cachePath);
	const areas = new Map<string, FileInfo[]>();
	for (const f of all) {
		const area = f.rel.includes("/") ? (f.rel.split("/")[0] as string) : ".";
		areas.set(area, [...(areas.get(area) ?? []), f]);
	}
	const rows = [...areas]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([area, files]) => [
			area,
			String(files.length),
			bytes(sum(files.map((f) => f.size))),
		]);
	rows.push(["total", String(all.length), bytes(sum(all.map((f) => f.size)))]);
	ctx.io.out(
		`Cache: ${ctx.config.cachePath}\n${table(["area", "files", "size"], rows)}\n`,
	);
	const fmp = await fmpEntries(ctx);
	const count = (k: Kind) => fmp.filter((f) => f.kind === k);
	const line = (k: Kind) =>
		`${count(k).length} ${k} (${bytes(sum(count(k).map((f) => f.size)))})`;
	ctx.io.out(
		`FMP entries: ${line("immutable")}, ${line("mutable")}, ${line("other")}\n`,
	);
	const b = await ctx.fmp.client.budget();
	ctx.io.out(`FMP calls today (${b.date} UTC): ${b.calls}/${b.limit}\n`);
	return 0;
};

export const cachePrune = async (
	ctx: Ctx,
	o: { olderThan: number },
): Promise<number> => {
	const cutoff = ctx.now().getTime() - o.olderThan * DAY_MS;
	const old = (await fmpEntries(ctx)).filter(
		(f) =>
			f.kind === "mutable" && f.fetchedAt && Date.parse(f.fetchedAt) < cutoff,
	);
	if (!ctx.globals.dryRun)
		for (const f of old) await rm(f.path, { force: true });
	const verb = ctx.globals.dryRun ? "Would delete" : "Deleted";
	ctx.io.out(
		`${verb} ${old.length} mutable FMP entries older than ${o.olderThan} days (${bytes(sum(old.map((f) => f.size)))})\n`,
	);
	if (ctx.globals.verbose || ctx.globals.dryRun)
		for (const f of old) ctx.io.out(`  ${f.rel}\n`);
	return 0;
};

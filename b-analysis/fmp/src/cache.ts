import { createHash } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import { readJson, writeJsonAtomic } from "./fs";

export type Params = Record<string, string | number>;

const EntrySchema = z.object({
	fetchedAt: z.string(),
	url: z.string(),
	params: z.record(z.union([z.string(), z.number()])),
	data: z.unknown().optional(),
	error: z.object({ status: z.number(), message: z.string() }).optional(),
});
export type CacheEntry = z.infer<typeof EntrySchema>;

export type CacheRef = { endpoint: string; symbol?: string; key: string };

const safeSegment = (s: string): string => s.replace(/[^A-Za-z0-9.^_-]/g, "_");

export const paramsKey = (params: Params): string => {
	const sorted = Object.keys(params)
		.sort()
		.map((k) => `${k}-${params[k]}`)
		.join("_");
	if (sorted === "") return "all";
	if (/^[A-Za-z0-9._-]{1,80}$/.test(sorted)) return sorted;
	return createHash("sha1").update(sorted).digest("hex");
};

export const createCache = (root: string) => {
	const pathOf = (ref: CacheRef): string =>
		join(
			root,
			...ref.endpoint.split("/"),
			safeSegment(ref.symbol ?? "_"),
			`${safeSegment(ref.key)}.json`,
		);

	const read = async (ref: CacheRef): Promise<CacheEntry | undefined> => {
		const parsed = EntrySchema.safeParse(await readJson(pathOf(ref)));
		return parsed.success ? parsed.data : undefined;
	};

	const write = (ref: CacheRef, entry: CacheEntry): Promise<void> =>
		writeJsonAtomic(pathOf(ref), entry);

	return { root, pathOf, read, write };
};
export type Cache = ReturnType<typeof createCache>;

export const ageMs = (entry: CacheEntry, now: Date): number =>
	now.getTime() - new Date(entry.fetchedAt).getTime();

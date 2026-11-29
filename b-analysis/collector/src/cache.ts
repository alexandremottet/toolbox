import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { z } from "zod";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export class OfflineMissError extends Error {
	constructor(readonly key: string) {
		super(`offline: nothing cached for ${key}`);
		this.name = "OfflineMissError";
	}
}

export const readJson = async (path: string): Promise<unknown> => {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return undefined;
	}
};

let tmpSeq = 0;
export const writeJson = async (path: string, data: unknown): Promise<void> => {
	await mkdir(dirname(path), { recursive: true });
	const tmp = `${path}.${process.pid}.${tmpSeq++}.tmp`;
	await writeFile(tmp, JSON.stringify(data));
	await rename(tmp, path);
};

type Entry = { fetchedAt: string; data: unknown };

const isEntry = (v: unknown): v is Entry =>
	typeof v === "object" && v !== null && "fetchedAt" in v && "data" in v;

export type CachedOptions<T extends z.ZodTypeAny> = {
	path: string;
	ttlMs: number;
	schema: T;
	now: () => Date;
	offline: boolean;
	load: () => Promise<z.infer<T>>;
};

export const cached = async <T extends z.ZodTypeAny>(
	o: CachedOptions<T>,
): Promise<z.infer<T>> => {
	const raw = await readJson(o.path);
	if (isEntry(raw)) {
		const parsed = o.schema.safeParse(raw.data);
		if (parsed.success) {
			const age = o.now().getTime() - new Date(raw.fetchedAt).getTime();
			if (o.offline || age < o.ttlMs) return parsed.data;
		}
	}
	if (o.offline) throw new OfflineMissError(o.path);
	const data = await o.load();
	await writeJson(o.path, { fetchedAt: o.now().toISOString(), data });
	return data;
};

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sha1 } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { PROMPT_VERSION } from "../prompts";
import type { Llm, LlmRequest } from "./types";

export interface LlmMeta {
	promptVersion: string;
	inputHash: string;
	model: string;
	at: string;
}

export interface LlmSession {
	run<T>(req: LlmRequest<T>): Promise<{ value: T; meta: LlmMeta }>;
	readonly stats: { calls: number; cacheHits: number };
}

const EntrySchema = z.object({
	promptVersion: z.string(),
	model: z.string(),
	at: z.string(),
	value: z.unknown(),
});

export interface SessionOptions {
	/** cache root; answers go to `<cacheDir>/llm/<sha1>.json`. No cache when omitted. */
	cacheDir?: string;
	/** ignore cached answers (they are still rewritten) */
	reanalyze?: boolean;
	now?: () => Date;
}

export const llmCacheKey = (system: string, prompt: string): string =>
	sha1(PROMPT_VERSION + system + prompt);

/** Wraps an Llm with the on-disk answer cache, call counters and in-flight de-duplication. */
export const createLlmSession = (
	llm: Llm,
	opts: SessionOptions = {},
): LlmSession => {
	const stats = { calls: 0, cacheHits: 0 };
	const inflight = new Map<
		string,
		Promise<{ value: unknown; meta: LlmMeta }>
	>();
	const now = opts.now ?? (() => new Date());
	const path = (key: string) =>
		opts.cacheDir ? join(opts.cacheDir, "llm", `${key}.json`) : "";

	const readCached = async (key: string) => {
		if (!opts.cacheDir || opts.reanalyze) return undefined;
		try {
			return EntrySchema.parse(JSON.parse(await readFile(path(key), "utf8")));
		} catch {
			return undefined;
		}
	};

	const write = async (key: string, entry: z.infer<typeof EntrySchema>) => {
		if (!opts.cacheDir) return;
		const target = path(key);
		await mkdir(join(opts.cacheDir, "llm"), { recursive: true });
		const tmp = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
		await writeFile(tmp, `${JSON.stringify(entry, null, 2)}\n`, "utf8");
		await rename(tmp, target);
	};

	const runOnce = async <T>(req: LlmRequest<T>, key: string) => {
		const cached = await readCached(key);
		if (cached && cached.promptVersion === PROMPT_VERSION) {
			const parsed = req.schema.safeParse(cached.value);
			if (parsed.success) {
				stats.cacheHits++;
				const meta = {
					promptVersion: PROMPT_VERSION,
					inputHash: key,
					model: cached.model,
					at: cached.at,
				};
				return { value: parsed.data, meta };
			}
		}
		stats.calls++;
		const value = await llm.complete(req);
		const at = now().toISOString();
		await write(key, {
			promptVersion: PROMPT_VERSION,
			model: llm.name,
			at,
			value,
		});
		return {
			value,
			meta: {
				promptVersion: PROMPT_VERSION,
				inputHash: key,
				model: llm.name,
				at,
			},
		};
	};

	return {
		stats,
		run: <T>(req: LlmRequest<T>) => {
			const key = llmCacheKey(req.system, req.prompt);
			let p = inflight.get(key);
			if (!p) {
				p = runOnce(req, key).finally(() => inflight.delete(key));
				inflight.set(key, p);
			}
			return p as Promise<{ value: T; meta: LlmMeta }>;
		},
	};
};

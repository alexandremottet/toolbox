import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { type Config, loadConfig } from "@toolbox/b-analysis-core";
import { parse } from "dotenv";

export type Env = Record<string, string | undefined>;

/** The b-analysis folder above `cwd` (it holds `.env.example`), or `cwd` itself outside it. */
export const findRoot = (cwd: string): string => {
	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		if (existsSync(join(dir, ".env.example"))) return dir;
		if (dirname(dir) === dir) return resolve(cwd);
	}
};

const readDotEnv = (root: string): Env => {
	const path = join(root, ".env");
	return existsSync(path) ? parse(readFileSync(path, "utf8")) : {};
};

export type GlobalFlags = {
	offline?: boolean;
	articleBody?: string;
	llm?: string;
};

const absolute = (root: string, p: string | undefined): string | undefined =>
	p === undefined || p === ""
		? undefined
		: isAbsolute(p)
			? p
			: resolve(root, p);

/** `.env` in that folder, then the process env, then the command-line flags (last wins). */
export const resolveConfig = (
	cwd: string,
	env: Env,
	flags: GlobalFlags = {},
): Config => {
	const root = findRoot(cwd);
	const merged: Env = { ...readDotEnv(root), ...env };
	if (flags.offline) merged.BANA_OFFLINE = "1";
	if (flags.articleBody) merged.BANA_ARTICLE_BODY = flags.articleBody;
	if (flags.llm) merged.BANA_LLM = flags.llm;
	merged.DATA_PATH = absolute(root, merged.DATA_PATH ?? "./data");
	merged.DICTIONARY_PATH = absolute(root, merged.DICTIONARY_PATH);
	const clean = Object.fromEntries(
		Object.entries(merged).filter(([, v]) => v !== undefined),
	);
	return loadConfig(clean);
};

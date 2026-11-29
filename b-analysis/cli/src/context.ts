import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Llm, createLlm } from "@toolbox/b-analysis-analyzer";
import type { Config } from "@toolbox/b-analysis-core";
import { createFmpClient } from "@toolbox/b-analysis-fmp";
import {
	type DictionaryWriter,
	createFsStore,
} from "@toolbox/b-analysis-store";
import ora, { type Ora } from "ora";
import pc from "picocolors";
import { isoDay } from "./dates";
import { type Env, resolveConfig } from "./env";
import { type CountedFmp, countFmp } from "./fmp";
import type { Globals } from "./program";

export type Io = { out: (s: string) => void; err: (s: string) => void };

export type Exec = (cmd: string, args: string[]) => Promise<string>;

export type AppOptions = {
	fetch?: typeof fetch;
	env?: Env;
	now?: () => Date;
	sleep?: (ms: number) => Promise<void>;
	cwd?: string;
	io?: Io;
	exec?: Exec;
	/** show an ora spinner on stderr (default: when stderr is a TTY) */
	spinner?: boolean;
};

export type Ctx = {
	config: Config;
	globals: Globals;
	io: Io;
	now: () => Date;
	today: string;
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	exec?: Exec;
	fmp: CountedFmp;
	store: DictionaryWriter;
	/** where the store writes: the real dictionary, or a scratch copy under --dry-run */
	storeRoot: string;
	llm: () => Llm;
	log: (msg: string) => void;
	note: (msg: string) => void;
	stopSpinner: () => void;
};

export const createCtx = async (
	opts: AppOptions,
	globals: Globals,
): Promise<Ctx> => {
	const env = opts.env ?? process.env;
	const config = resolveConfig(opts.cwd ?? process.cwd(), env, globals);
	const now = opts.now ?? (() => new Date());
	const io: Io = opts.io ?? {
		out: (s) => process.stdout.write(s),
		err: (s) => process.stderr.write(s),
	};
	const fmp = countFmp(
		createFmpClient({
			apiKey: config.fmpApiKey,
			cacheDir: config.cachePath,
			offline: config.offline,
			dailyLimit: config.fmpDailyLimit,
			articlesMaxPagesPerRun: config.fmpArticlesPagesPerRun,
			...(opts.fetch ? { fetch: opts.fetch } : {}),
			...(opts.sleep ? { sleep: opts.sleep } : {}),
			now,
		}),
	);
	let storeRoot = config.dictionaryPath;
	if (globals.dryRun) {
		storeRoot = await mkdtemp(join(tmpdir(), "bana-dry-run-"));
		await cp(config.dictionaryPath, storeRoot, { recursive: true }).catch(
			() => undefined,
		);
	}
	let llm: Llm | undefined;
	const useSpinner =
		!globals.verbose && (opts.spinner ?? process.stderr.isTTY === true);
	let spinner: Ora | undefined;
	const log = (msg: string) => {
		if (globals.verbose) io.err(`${pc.dim(msg)}\n`);
		else if (useSpinner) {
			spinner ??= ora({ stream: process.stderr }).start();
			spinner.text = msg;
		}
	};
	const stopSpinner = () => {
		spinner?.stop();
		spinner = undefined;
	};
	return {
		config,
		globals,
		io,
		now,
		today: isoDay(now()),
		fetch: opts.fetch,
		sleep: opts.sleep,
		exec: opts.exec,
		fmp,
		store: createFsStore(storeRoot),
		storeRoot,
		llm: () => {
			llm ??= createLlm(config);
			return llm;
		},
		log,
		note: (msg) => {
			stopSpinner();
			io.err(`${pc.cyan("note")} ${msg}\n`);
		},
		stopSpinner,
	};
};

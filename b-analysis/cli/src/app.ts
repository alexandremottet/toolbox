import { readFile } from "node:fs/promises";
import { CommanderError } from "commander";
import pc from "picocolors";
import { cachePrune, cacheStats } from "./commands/cache";
import {
	groupAdd,
	groupCreate,
	groupList,
	groupRemove,
} from "./commands/groups";
import { methods } from "./commands/methods";
import { probe } from "./commands/probe";
import { status } from "./commands/status";
import {
	add,
	exportPrices,
	init,
	rebuild,
	rescore,
	update,
} from "./commands/stocks";
import { type AppOptions, type Ctx, type Io, createCtx } from "./context";
import { UsageError } from "./dates";
import { listFiles } from "./files";
import { type Globals, type Handlers, buildProgram } from "./program";
import { errorText } from "./run";

export type { AppOptions } from "./context";

const WRITES = true;
const READS = false;

/** Under --dry-run the store writes to a scratch copy; this compares it with the real one. */
const dryRunSummary = async (ctx: Ctx) => {
	const before = new Map(
		(await listFiles(ctx.config.dictionaryPath)).map((f) => [f.rel, f.path]),
	);
	const after = await listFiles(ctx.storeRoot);
	const added: string[] = [];
	const changed: string[] = [];
	for (const f of after) {
		const old = before.get(f.rel);
		if (!old) added.push(f.rel);
		else if ((await readFile(old, "utf8")) !== (await readFile(f.path, "utf8")))
			changed.push(f.rel);
	}
	const { io } = ctx;
	io.out(
		`\n${pc.cyan("dry run")}: nothing written to ${ctx.config.dictionaryPath}\n`,
	);
	if (added.length + changed.length === 0) io.out("  no dictionary changes\n");
	for (const f of added) io.out(`  ${pc.green("+")} ${f}\n`);
	for (const f of changed) io.out(`  ${pc.yellow("~")} ${f}\n`);
};

const formatError = (e: unknown, verbose: boolean): string => {
	if (
		e instanceof Error &&
		e.name === "ZodError" &&
		"issues" in e &&
		Array.isArray(e.issues)
	)
		return `invalid settings: ${e.issues
			.map(
				(i: { path?: unknown[]; message?: string }) =>
					`${i.path?.join(".")}: ${i.message}`,
			)
			.join("; ")}`;
	if (verbose && e instanceof Error && e.stack) return e.stack;
	return errorText(e);
};

export const createApp = (opts: AppOptions = {}) => {
	const io: Io = opts.io ?? {
		out: (s) => process.stdout.write(s),
		err: (s) => process.stderr.write(s),
	};

	const wrap =
		<A extends unknown[]>(
			writes: boolean,
			fn: (ctx: Ctx, ...args: A) => Promise<number>,
		) =>
		async (...args: [...A, Globals]): Promise<number> => {
			const g = args[args.length - 1] as Globals;
			const rest = args.slice(0, -1) as unknown as A;
			let ctx: Ctx | undefined;
			try {
				ctx = await createCtx({ ...opts, io }, g);
				const code = await fn(ctx, ...rest);
				if (writes && g.dryRun) await dryRunSummary(ctx);
				return code;
			} catch (e) {
				ctx?.stopSpinner();
				const prefix = e instanceof UsageError ? "usage" : "error";
				io.err(`${pc.red(prefix)}: ${formatError(e, g.verbose)}\n`);
				return e instanceof UsageError ? 2 : 1;
			}
		};

	const handlers: Handlers = {
		init: wrap(WRITES, init),
		add: wrap(WRITES, add),
		update: wrap(WRITES, update),
		rebuild: wrap(WRITES, rebuild),
		rescore: wrap(WRITES, rescore),
		groupCreate: wrap(WRITES, groupCreate),
		groupAdd: wrap(WRITES, groupAdd),
		groupRemove: wrap(WRITES, groupRemove),
		groupList: wrap(READS, groupList),
		exportPrices: wrap(WRITES, exportPrices),
		status: wrap(READS, status),
		cacheStats: wrap(READS, cacheStats),
		cachePrune: wrap(READS, cachePrune),
		probe: wrap(READS, probe),
		methods: wrap(WRITES, methods),
	};

	return {
		/** argv without the node and script entries; resolves to the exit code */
		run: async (argv: string[]): Promise<number> => {
			let code = 0;
			const program = buildProgram(
				handlers,
				(c) => {
					code = c;
				},
				(root) =>
					root
						.exitOverride()
						.configureOutput({ writeOut: io.out, writeErr: io.err }),
			);
			try {
				await program.parseAsync(argv, { from: "user" });
			} catch (e) {
				if (e instanceof CommanderError) return e.exitCode;
				throw e;
			}
			return code;
		},
	};
};

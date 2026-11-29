import { Command, InvalidArgumentError, Option } from "commander";
import { UsageError, assertDay, parseDays } from "./dates";

export type ArticleBodyMode = "fmp-only" | "auto" | "always";
export type LlmName = "claude-cli" | "anthropic-api" | "fake";

export type Globals = {
	offline: boolean;
	articleBody?: ArticleBodyMode;
	llm?: LlmName;
	dryRun: boolean;
	verbose: boolean;
};

export type AddOpts = {
	fmpSymbol?: string;
	benchmark?: string;
	sector?: string;
	from?: string;
};
export type UpdateOpts = { all: boolean; from?: string; to?: string };
export type RebuildOpts = { from?: string; reanalyze: boolean };
export type GroupCreateOpts = { nameEn?: string; nameFr?: string };
export type ProbeOpts = { symbol?: string };

type Code = Promise<number>;

export interface Handlers {
	init(g: Globals): Code;
	add(ticker: string, o: AddOpts, g: Globals): Code;
	update(tickers: string[], o: UpdateOpts, g: Globals): Code;
	rebuild(ticker: string, o: RebuildOpts, g: Globals): Code;
	rescore(tickers: string[], o: { all: boolean }, g: Globals): Code;
	groupCreate(
		id: string,
		tickers: string[],
		o: GroupCreateOpts,
		g: Globals,
	): Code;
	groupAdd(id: string, tickers: string[], g: Globals): Code;
	groupRemove(id: string, tickers: string[], g: Globals): Code;
	groupList(g: Globals): Code;
	exportPrices(tickers: string[], g: Globals): Code;
	status(g: Globals): Code;
	cacheStats(g: Globals): Code;
	cachePrune(o: { olderThan: number }, g: Globals): Code;
	probe(o: ProbeOpts, g: Globals): Code;
	methods(tickers: string[], g: Globals): Code;
}

const day = (name: string) => (value: string) => {
	try {
		return assertDay(value, name);
	} catch (e) {
		throw new InvalidArgumentError(
			e instanceof UsageError ? e.message : String(e),
		);
	}
};

const days = (value: string) => {
	try {
		return parseDays(value);
	} catch (e) {
		throw new InvalidArgumentError(
			e instanceof UsageError ? e.message : String(e),
		);
	}
};

const upper = (xs: string[]) => xs.map((x) => x.toUpperCase());

/** `onCode` receives each handler's exit code; `configure` runs before subcommands inherit settings. */
export const buildProgram = (
	h: Handlers,
	onCode: (code: number) => void,
	configure: (root: Command) => void = () => {},
): Command => {
	const program = new Command("bana")
		.description(
			"Build and maintain the b-analysis dictionary of stock moves and their reasons",
		)
		.option("--offline", "cache only, no network", false)
		.addOption(
			new Option(
				"--article-body <mode>",
				"publisher pages: fmp-only, auto or always",
			).choices(["fmp-only", "auto", "always"]),
		)
		.addOption(
			new Option("--llm <adapter>", "LLM adapter").choices([
				"claude-cli",
				"anthropic-api",
				"fake",
			]),
		)
		.option("--dry-run", "no dictionary writes, print what would change", false)
		.option("--verbose", "print every step", false)
		.showHelpAfterError();
	configure(program);

	const globals = (): Globals => {
		const o = program.opts<Globals>();
		return {
			offline: o.offline === true,
			dryRun: o.dryRun === true,
			verbose: o.verbose === true,
			...(o.articleBody ? { articleBody: o.articleBody } : {}),
			...(o.llm ? { llm: o.llm } : {}),
		};
	};
	const run = async (p: Code) => onCode(await p);

	program
		.command("init")
		.description("create DICTIONARY_PATH/index.json if missing")
		.action(() => run(h.init(globals())));

	program
		.command("add <ticker>")
		.description(
			"add a stock (profile from FMP, defaults or flags), then run update",
		)
		.option(
			"--fmp-symbol <symbol>",
			"FMP symbol when it differs from the ticker",
		)
		.option(
			"--benchmark <symbol>",
			"market benchmark (default SPY on the free plan)",
		)
		.option("--sector <symbol>", "sector benchmark, e.g. ^SOX")
		.option(
			"--from <date>",
			"first day to analyze (default 5 years ago)",
			day("--from"),
		)
		.action((ticker: string, o: AddOpts) =>
			run(h.add(ticker.toUpperCase(), o, globals())),
		);

	program
		.command("update [tickers...]")
		.description("incremental: from the last run (minus 30 days) to today")
		.option("--all", "every stock in the dictionary", false)
		.option("--from <date>", "override the start", day("--from"))
		.option("--to <date>", "override the end", day("--to"))
		.action((tickers: string[], o: UpdateOpts) =>
			run(h.update(upper(tickers), o, globals())),
		);

	program
		.command("rebuild <ticker>")
		.description("full range again; --reanalyze ignores the LLM cache")
		.option(
			"--from <date>",
			"first day (default: the range already covered)",
			day("--from"),
		)
		.option(
			"--reanalyze",
			"ignore cached LLM answers (FMP cache is still used)",
			false,
		)
		.action((ticker: string, o: RebuildOpts) =>
			run(h.rebuild(ticker.toUpperCase(), o, globals())),
		);

	program
		.command("rescore [tickers...]")
		.description("only re-score pending predictions (no LLM)")
		.option("--all", "every stock in the dictionary", false)
		.action((tickers: string[], o: { all: boolean }) =>
			run(h.rescore(upper(tickers), o, globals())),
		);

	const group = program.command("group").description("manage stock groups");
	group
		.command("create <id> <tickers...>")
		.description("create or replace a group")
		.option("--name-en <name>", "English name")
		.option("--name-fr <name>", "French name")
		.action((id: string, tickers: string[], o: GroupCreateOpts) =>
			run(h.groupCreate(id, upper(tickers), o, globals())),
		);
	group
		.command("add <id> <tickers...>")
		.description("add stocks to a group")
		.action((id: string, tickers: string[]) =>
			run(h.groupAdd(id, upper(tickers), globals())),
		);
	group
		.command("remove <id> <tickers...>")
		.description("remove stocks from a group")
		.action((id: string, tickers: string[]) =>
			run(h.groupRemove(id, upper(tickers), globals())),
		);
	group
		.command("list")
		.description("list groups")
		.action(() => run(h.groupList(globals())));

	program
		.command("export-prices [tickers...]")
		.description("write stocks/<T>/prices.json for the UI")
		.action((tickers: string[]) =>
			run(h.exportPrices(upper(tickers), globals())),
		);

	program
		.command("methods [tickers...]")
		.description(
			"run the comparison methods (no LLM, cache first) and write signals + methods/summary.json",
		)
		.action((tickers: string[]) => run(h.methods(upper(tickers), globals())));

	program
		.command("status")
		.description("per stock: range, events, predictions, last run, cache size")
		.action(() => run(h.status(globals())));

	const cache = program
		.command("cache")
		.description("inspect or prune the cache");
	cache
		.command("stats")
		.description("files and sizes per cache area")
		.action(() => run(h.cacheStats(globals())));
	cache
		.command("prune")
		.description("delete mutable FMP cache entries older than the given age")
		.requiredOption("--older-than <days>", "age such as 180d", days)
		.action((o: { olderThan: number }) => run(h.cachePrune(o, globals())));

	program
		.command("probe")
		.description(
			"check the FMP key against every endpoint, the LLM and SEC settings",
		)
		.option(
			"--symbol <symbol>",
			"symbol to probe with (default: first stock, or AAPL)",
		)
		.action((o: ProbeOpts) => run(h.probe(o, globals())));

	return program;
};

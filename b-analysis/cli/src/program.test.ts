import { describe, expect, it } from "vitest";
import { type Handlers, buildProgram } from "./program";

type Call = { name: keyof Handlers; args: unknown[] };

const parse = async (...argv: string[]) => {
	const calls: Call[] = [];
	const record =
		(name: keyof Handlers) =>
		async (...args: unknown[]) => {
			calls.push({ name, args });
			return 0;
		};
	const names: (keyof Handlers)[] = [
		"init",
		"add",
		"update",
		"rebuild",
		"rescore",
		"groupCreate",
		"groupAdd",
		"groupRemove",
		"groupList",
		"exportPrices",
		"status",
		"cacheStats",
		"cachePrune",
		"probe",
	];
	const handlers = Object.fromEntries(
		names.map((n) => [n, record(n)]),
	) as unknown as Handlers;
	let err = "";
	const codes: number[] = [];
	const program = buildProgram(
		handlers,
		(c) => codes.push(c),
		(root) =>
			root.exitOverride().configureOutput({
				writeOut: () => {},
				writeErr: (s) => {
					err += s;
				},
			}),
	);
	let thrown: unknown;
	try {
		await program.parseAsync(argv, { from: "user" });
	} catch (e) {
		thrown = e;
	}
	return { calls, call: calls[0], err, thrown, codes };
};

const G = { offline: false, dryRun: false, verbose: false };

describe("command parsing", () => {
	it("init", async () => {
		expect((await parse("init")).call).toEqual({ name: "init", args: [G] });
	});

	it("add with every flag and global flags", async () => {
		const { call } = await parse(
			"--offline",
			"--article-body",
			"fmp-only",
			"--llm",
			"fake",
			"--dry-run",
			"--verbose",
			"add",
			"asml.as",
			"--fmp-symbol",
			"ASML.AS",
			"--benchmark",
			"^AEX",
			"--sector",
			"^SOX",
			"--from",
			"2021-01-01",
		);
		expect(call).toEqual({
			name: "add",
			args: [
				"ASML.AS",
				{
					fmpSymbol: "ASML.AS",
					benchmark: "^AEX",
					sector: "^SOX",
					from: "2021-01-01",
				},
				{
					offline: true,
					dryRun: true,
					verbose: true,
					articleBody: "fmp-only",
					llm: "fake",
				},
			],
		});
	});

	it("add without flags", async () => {
		expect((await parse("add", "NVDA")).call).toEqual({
			name: "add",
			args: ["NVDA", {}, G],
		});
	});

	it("rejects a bad date and an unknown choice", async () => {
		const bad = await parse("add", "NVDA", "--from", "2021-13-45");
		expect(bad.calls).toHaveLength(0);
		expect(bad.err).toMatch(/--from must be a date YYYY-MM-DD/);
		const choice = await parse("--llm", "gpt", "status");
		expect(choice.calls).toHaveLength(0);
		expect(choice.err).toMatch(
			/Allowed choices are claude-cli, anthropic-api, fake/,
		);
	});

	it("update: tickers, --all, --from, --to", async () => {
		expect(
			(
				await parse(
					"update",
					"nvda",
					"AAPL",
					"--from",
					"2024-01-01",
					"--to",
					"2024-06-30",
				)
			).call,
		).toEqual({
			name: "update",
			args: [
				["NVDA", "AAPL"],
				{ all: false, from: "2024-01-01", to: "2024-06-30" },
				G,
			],
		});
		expect((await parse("update", "--all")).call).toEqual({
			name: "update",
			args: [[], { all: true }, G],
		});
	});

	it("rebuild", async () => {
		expect(
			(await parse("rebuild", "NVDA", "--from", "2021-01-01", "--reanalyze"))
				.call,
		).toEqual({
			name: "rebuild",
			args: ["NVDA", { from: "2021-01-01", reanalyze: true }, G],
		});
		expect((await parse("rebuild", "NVDA")).call?.args[1]).toEqual({
			reanalyze: false,
		});
	});

	it("rescore", async () => {
		expect((await parse("rescore", "NVDA")).call).toEqual({
			name: "rescore",
			args: [["NVDA"], { all: false }, G],
		});
		expect((await parse("rescore", "--all")).call?.args[1]).toEqual({
			all: true,
		});
	});

	it("group create / add / remove / list", async () => {
		expect(
			(
				await parse(
					"group",
					"create",
					"semis",
					"--name-en",
					"Semis",
					"--name-fr",
					"Semi-conducteurs",
					"NVDA",
					"asml",
				)
			).call,
		).toEqual({
			name: "groupCreate",
			args: [
				"semis",
				["NVDA", "ASML"],
				{ nameEn: "Semis", nameFr: "Semi-conducteurs" },
				G,
			],
		});
		expect((await parse("group", "add", "semis", "AAPL")).call).toEqual({
			name: "groupAdd",
			args: ["semis", ["AAPL"], G],
		});
		expect(
			(await parse("group", "remove", "semis", "AAPL", "NVDA")).call,
		).toEqual({
			name: "groupRemove",
			args: ["semis", ["AAPL", "NVDA"], G],
		});
		expect((await parse("group", "list")).call).toEqual({
			name: "groupList",
			args: [G],
		});
		expect((await parse("group", "add", "semis")).calls).toHaveLength(0);
	});

	it("export-prices", async () => {
		expect((await parse("export-prices")).call).toEqual({
			name: "exportPrices",
			args: [[], G],
		});
		expect((await parse("export-prices", "NVDA")).call?.args[0]).toEqual([
			"NVDA",
		]);
	});

	it("status", async () => {
		expect((await parse("status")).call).toEqual({ name: "status", args: [G] });
	});

	it("cache stats / prune", async () => {
		expect((await parse("cache", "stats")).call).toEqual({
			name: "cacheStats",
			args: [G],
		});
		expect(
			(await parse("cache", "prune", "--older-than", "180d")).call,
		).toEqual({
			name: "cachePrune",
			args: [{ olderThan: 180 }, G],
		});
		expect((await parse("cache", "prune")).calls).toHaveLength(0);
		expect((await parse("cache", "prune", "--older-than", "soon")).err).toMatch(
			/180d/,
		);
	});

	it("probe", async () => {
		expect((await parse("probe")).call).toEqual({
			name: "probe",
			args: [{}, G],
		});
		expect((await parse("probe", "--symbol", "NVDA")).call?.args[0]).toEqual({
			symbol: "NVDA",
		});
	});

	it("passes the handler exit code through", async () => {
		expect((await parse("status")).codes).toEqual([0]);
	});
});

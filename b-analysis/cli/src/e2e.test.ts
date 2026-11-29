import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	DictionaryIndexSchema,
	GroupSchema,
	MethodsSummarySchema,
	PricesFileSchema,
	RunLogSchema,
	SignalsFileSchema,
	TrendSchema,
	YearFileSchema,
} from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import {
	type Reply,
	captureIo,
	fakeClock,
	fakeFetch,
	route,
	tempDir,
} from "./__fixtures__/fake";
import { createApp } from "./app";
import { listFiles } from "./files";

const setup = async (
	extraEnv: Record<string, string> = {},
	r: (url: URL) => Reply | undefined = route,
) => {
	const dir = await tempDir();
	const clock = fakeClock("2026-11-19T12:00:00Z");
	const net = fakeFetch(r);
	const env = {
		FMP_API_KEY: "test-key",
		DATA_PATH: "./data",
		BANA_LLM: "fake",
		SEC_USER_AGENT: "b-analysis test@example.com",
		...extraEnv,
	};
	const bana = async (...argv: string[]) => {
		const { io, c } = captureIo();
		const app = createApp({
			fetch: net.fetch,
			env,
			cwd: dir,
			now: clock.now,
			sleep: clock.sleep,
			io,
			spinner: false,
		});
		const code = await app.run(argv);
		return { code, ...c };
	};
	return { dir, dict: join(dir, "data", "dictionary"), clock, net, bana };
};

type Check = {
	safeParse(v: unknown): { success: boolean; error?: { message: string } };
};

const yearsManifest: Check = {
	safeParse: (v) => {
		const ok =
			typeof v === "object" &&
			v !== null &&
			"years" in v &&
			Array.isArray(v.years) &&
			v.years.every((y: unknown) => Number.isInteger(y));
		return ok
			? { success: true }
			: { success: false, error: { message: "bad years.json" } };
	},
};

const SCHEMAS: [RegExp, Check][] = [
	[/^index\.json$/, DictionaryIndexSchema],
	[/^runs\.json$/, RunLogSchema.array()],
	[/^groups\/[a-z0-9-]+\.json$/, GroupSchema],
	[/^stocks\/[^/]+\/events\/\d{4}\.json$/, YearFileSchema],
	[/^stocks\/[^/]+\/years\.json$/, yearsManifest],
	[/^stocks\/[^/]+\/trends\.json$/, TrendSchema.array()],
	[/^stocks\/[^/]+\/prices\.json$/, PricesFileSchema],
	[/^stocks\/[^/]+\/signals\.json$/, SignalsFileSchema],
	[/^methods\/summary\.json$/, MethodsSummarySchema],
];

const validateTree = async (root: string): Promise<string[]> => {
	const files = (await listFiles(root)).map((f) => f.rel).sort();
	for (const rel of files) {
		const schema = SCHEMAS.find(([re]) => re.test(rel))?.[1];
		expect(schema, `no schema for ${rel}`).toBeDefined();
		const parsed = schema?.safeParse(
			JSON.parse(await readFile(join(root, rel), "utf8")),
		);
		expect(parsed?.success, `${rel}: ${parsed?.error?.message}`).toBe(true);
	}
	return files;
};

const json = async (path: string) => JSON.parse(await readFile(path, "utf8"));

describe("bana end to end (fake FMP, SEC, GDELT and LLM)", () => {
	it("add NVDA, update NVDA, group create semis build a valid dictionary", async () => {
		const s = await setup();

		const added = await s.bana("add", "NVDA", "--from", "2024-11-19");
		expect(added.err).not.toMatch(/error:/);
		expect(added.code).toBe(0);
		expect(added.out).toMatch(
			/Added NVDA \(NVDA, NASDAQ, USD, America\/New_York\), benchmark SPY/,
		);
		expect(added.out).toMatch(/stock\s+moves/);

		const index = DictionaryIndexSchema.parse(
			await json(join(s.dict, "index.json")),
		);
		const nvda = index.stocks[0];
		expect(nvda).toMatchObject({
			ticker: "NVDA",
			benchmark: "SPY",
			analyzedFrom: "2024-11-19",
		});
		expect(nvda?.lastAnalyzedAt).toBeDefined();
		expect(nvda?.sectorBenchmark).toBeUndefined();

		const files = await validateTree(s.dict);
		expect(files).toEqual(
			expect.arrayContaining([
				"index.json",
				"runs.json",
				"stocks/NVDA/prices.json",
				"stocks/NVDA/trends.json",
				"stocks/NVDA/years.json",
				"stocks/NVDA/events/2025.json",
				"stocks/NVDA/events/2026.json",
			]),
		);
		const events2025 = YearFileSchema.parse(
			await json(join(s.dict, "stocks/NVDA/events/2025.json")),
		).events.map((e) => e.date);
		expect(events2025).toEqual(
			expect.arrayContaining(["2025-01-27", "2025-04-09", "2025-11-20"]),
		);

		s.clock.set("2026-11-21T12:00:00Z");
		const fmpBefore = s.net.calls.filter(
			(c) => c.url.host === "financialmodelingprep.com",
		).length;
		const updated = await s.bana("update", "NVDA");
		expect(updated.code).toBe(0);
		const fmpAfter = s.net.calls.filter(
			(c) => c.url.host === "financialmodelingprep.com",
		).length;
		// Only the current-year price chunks are re-fetched; past years come from the cache.
		expect(fmpAfter - fmpBefore).toBeLessThanOrEqual(6);
		const runs = RunLogSchema.array().parse(
			await json(join(s.dict, "runs.json")),
		);
		expect(runs).toHaveLength(2);
		expect(runs[1]).toMatchObject({
			ticker: "NVDA",
			from: "2026-10-20",
			to: "2026-11-21",
		});

		const grouped = await s.bana(
			"group",
			"create",
			"semis",
			"--name-en",
			"Semis",
			"--name-fr",
			"Semi-conducteurs",
			"NVDA",
		);
		expect(grouped.code).toBe(0);
		const group = GroupSchema.parse(
			await json(join(s.dict, "groups/semis.json")),
		);
		expect(group).toMatchObject({
			id: "semis",
			name: { en: "Semis", fr: "Semi-conducteurs" },
			members: ["NVDA"],
		});
		const after = DictionaryIndexSchema.parse(
			await json(join(s.dict, "index.json")),
		);
		expect(after.stocks[0]?.groups).toEqual(["semis"]);
		await validateTree(s.dict);

		const st = await s.bana("status");
		expect(st.code).toBe(0);
		expect(st.out).toMatch(/NVDA\s+2024-11-19 → 2026-11-21/);
		expect(st.out).toMatch(/Groups: semis \(NVDA\)/);

		const list = await s.bana("group", "list");
		expect(list.out).toMatch(/semis\s+Semis\s+Semi-conducteurs\s+NVDA/);

		const netBefore = s.net.calls.length;
		const m = await s.bana("--offline", "methods");
		expect(m.err).not.toMatch(/error:/);
		expect(m.code).toBe(0);
		expect(s.net.calls.length).toBe(netBefore);
		expect(m.out).toMatch(/Earnings reaction score/);
		const signals = SignalsFileSchema.parse(
			await json(join(s.dict, "stocks/NVDA/signals.json")),
		);
		expect(signals.signals.length).toBeGreaterThan(0);
		const outside = signals.signals.filter(
			(x) => x.asOf < "2024-11-19" || x.asOf > "2026-11-21",
		);
		expect(outside.map((x) => `${x.methodId} ${x.asOf}`)).toEqual([]);
		const summary = MethodsSummarySchema.parse(
			await json(join(s.dict, "methods/summary.json")),
		);
		expect(summary.tickers).toEqual(["NVDA"]);
		expect(
			summary.stats.some(
				(x) => x.methodId === "earnings_score" && x.ticker === "ALL",
			),
		).toBe(true);
		await validateTree(s.dict);

		const offline = await s.bana("--offline", "rescore", "NVDA");
		expect(offline.code).toBe(0);
		expect(offline.out).toMatch(/pending/);

		const dry = await s.bana("--dry-run", "group", "add", "semis", "AAPL");
		expect(dry.out).toMatch(/dry run/);
		expect((await json(join(s.dict, "groups/semis.json"))).members).toEqual([
			"NVDA",
		]);
	}, 120_000);

	it("stops cleanly with exit 0 when the daily FMP budget runs out", async () => {
		const s = await setup({ BANA_FMP_DAILY_LIMIT: "3" });
		const r = await s.bana("add", "NVDA", "--from", "2025-06-01");
		expect(r.code).toBe(0);
		expect(r.err).toContain(
			"Daily FMP limit reached (3). Re-run tomorrow; everything fetched so far is cached.",
		);
		const index = DictionaryIndexSchema.parse(
			await json(join(s.dict, "index.json")),
		);
		expect(index.stocks.map((x) => x.ticker)).toEqual(["NVDA"]);
		expect(index.stocks[0]?.lastAnalyzedAt).toBeUndefined();
	}, 60_000);

	it("exits 1 when an unknown ticker has no FMP profile on the plan", async () => {
		const s = await setup();
		const r = await s.bana("add", "AMD", "--from", "2025-06-01");
		expect(r.code).toBe(1);
		expect(r.err).toMatch(/FMP profile for AMD is not on your plan/);
	});

	it("exits 1 on quality errors (no price data) and says so at the end", async () => {
		const s = await setup({}, (url) =>
			url.pathname.endsWith("/dividend-adjusted") &&
			url.searchParams.get("symbol") === "NVDA"
				? { body: [] }
				: route(url),
		);
		const r = await s.bana("add", "NVDA", "--from", "2026-06-01");
		expect(r.code).toBe(1);
		expect(r.err).toMatch(
			/Errors \(stock not analyzed\)[\s\S]*NVDA: no price data/,
		);
	});

	it("status, probe and cache work on an empty dictionary", async () => {
		const s = await setup();
		const st = await s.bana("status");
		expect(st.code).toBe(0);
		expect(st.out).toContain("No stocks yet");

		const p = await s.bana("--llm", "fake", "probe");
		expect(p.out).toMatch(/profile\s+AAPL\s+blocked\s+1/);
		expect(p.out).toMatch(/fmp-articles\s+-\s+free/);
		expect(p.out).toMatch(/FMP budget today \(2026-11-19 UTC\): \d+\/250 used/);
		const again = await s.bana("--llm", "fake", "probe");
		expect(again.out).toMatch(/profile\s+AAPL\s+blocked\s+cached/);

		const stats = await s.bana("cache", "stats");
		expect(stats.out).toMatch(/fmp\s+\d+/);
		const prune = await s.bana("cache", "prune", "--older-than", "0d");
		expect(prune.out).toMatch(/Deleted \d+ mutable FMP entries/);
	});
});

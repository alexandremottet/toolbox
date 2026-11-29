import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createFmpClient } from "@toolbox/b-analysis-fmp";
import { describe, expect, it } from "vitest";
import {
	type Reply,
	fakeClock,
	fakeFetch,
	fixture,
	route,
	tempDir,
} from "./__fixtures__/fake";
import { addDays, yearsBefore } from "./dates";
import { resolveStock, venueOf } from "./defaults";
import { findRoot, resolveConfig } from "./env";

describe("env", () => {
	it("finds the b-analysis folder, reads its .env and resolves relative paths there", async () => {
		const root = await tempDir();
		await writeFile(join(root, ".env.example"), "");
		await writeFile(
			join(root, ".env"),
			"FMP_API_KEY=from-file\nDATA_PATH=./data\nBANA_LLM=fake\n",
		);
		const sub = join(root, "cli");
		await mkdir(sub, { recursive: true });
		expect(findRoot(sub)).toBe(root);
		const c = resolveConfig(sub, { BANA_LLM: "anthropic-api" });
		expect(c.fmpApiKey).toBe("from-file");
		expect(c.llm).toBe("anthropic-api");
		expect(c.dataPath).toBe(join(root, "data"));
		expect(c.dictionaryPath).toBe(join(root, "data", "dictionary"));
		expect(c.cachePath).toBe(join(root, "data", "cache"));
	});

	it("lets flags override env", async () => {
		const dir = await tempDir();
		const c = resolveConfig(
			dir,
			{ DICTIONARY_PATH: "dict" },
			{ offline: true, articleBody: "always", llm: "fake" },
		);
		expect(c).toMatchObject({
			offline: true,
			articleBody: "always",
			llm: "fake",
			dictionaryPath: join(dir, "dict"),
		});
	});
});

describe("dates", () => {
	it("computes the default range start and day offsets", () => {
		expect(yearsBefore("2026-11-19", 5)).toBe("2021-11-19");
		expect(yearsBefore("2028-02-29", 1)).toBe("2027-02-28");
		expect(addDays("2026-03-01", -30)).toBe("2026-01-30");
	});
});

const client = async (r: (url: URL) => Reply | undefined) =>
	createFmpClient({
		apiKey: "k",
		cacheDir: await tempDir(),
		fetch: fakeFetch(r).fetch,
		...fakeClock("2026-11-19T12:00:00Z"),
	});

describe("add defaults", () => {
	const today = "2026-11-19";

	it("uses the free-plan defaults for NVDA", async () => {
		const notes: string[] = [];
		const s = await resolveStock(
			"nvda",
			{},
			{ fmp: await client(route), today, note: (m) => notes.push(m) },
		);
		expect(s).toEqual({
			ticker: "NVDA",
			fmpSymbol: "NVDA",
			name: "NVIDIA Corporation",
			exchange: "NASDAQ",
			currency: "USD",
			timezone: "America/New_York",
			benchmark: "SPY",
			groups: [],
		});
		expect(notes).toEqual([]);
	});

	it("falls back from ASML.AS to the Nasdaq listing on the free plan, and says so", async () => {
		const notes: string[] = [];
		const s = await resolveStock(
			"ASML.AS",
			{},
			{ fmp: await client(route), today, note: (m) => notes.push(m) },
		);
		expect(s).toMatchObject({
			ticker: "ASML",
			fmpSymbol: "ASML",
			benchmark: "SPY",
			currency: "USD",
		});
		expect(notes[0]).toMatch(/ASML\.AS needs a paid FMP plan/);
	});

	it("picks ASML.AS with ^AEX and ^SOX when the plan has them", async () => {
		const premium = (url: URL): Reply | undefined => {
			const q = url.searchParams.get("symbol") ?? "";
			if (url.pathname.endsWith("/profile") && q === "ASML.AS")
				return {
					body: [
						{
							symbol: "ASML.AS",
							companyName: "ASML Holding N.V.",
							currency: "EUR",
							exchange: "AMS",
						},
					],
				};
			if (url.pathname.endsWith("/historical-price-eod/full"))
				return {
					body: [
						{
							symbol: q,
							date: "2026-11-18",
							open: 1,
							high: 1,
							low: 1,
							close: 1,
							volume: 1,
						},
					],
				};
			return route(url);
		};
		const s = await resolveStock(
			"ASML",
			{},
			{ fmp: await client(premium), today, note: () => {} },
		);
		expect(s).toMatchObject({
			ticker: "ASML.AS",
			fmpSymbol: "ASML.AS",
			currency: "EUR",
			timezone: "Europe/Amsterdam",
			benchmark: "^AEX",
			sectorBenchmark: "^SOX",
		});
	});

	it("infers timezone and benchmark from the profile; flags win", async () => {
		const r = (url: URL): Reply | undefined =>
			url.pathname.endsWith("/profile")
				? {
						body: [
							{
								symbol: "AIR.PA",
								companyName: "Airbus SE",
								currency: "EUR",
								exchange: "PAR",
							},
						],
					}
				: { status: 402, body: fixture("402-restricted-endpoint.txt") };
		const notes: string[] = [];
		const s = await resolveStock(
			"AIR.PA",
			{ sector: "^SX5E" },
			{ fmp: await client(r), today, note: (m) => notes.push(m) },
		);
		expect(s).toMatchObject({
			timezone: "Europe/Paris",
			benchmark: "SPY",
			sectorBenchmark: "^SX5E",
			currency: "EUR",
		});
		expect(notes).toEqual([
			"^FCHI is not on your FMP plan: benchmark SPY instead",
		]);
		expect(venueOf("NYSE", "KO")?.timezone).toBe("America/New_York");
	});
});

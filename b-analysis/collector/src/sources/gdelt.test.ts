import { describe, expect, it } from "vitest";
import {
	ASML,
	NVDA,
	fakeClock,
	fakeFetch,
	fixtureJson,
	tempDir,
} from "../__fixtures__/fake";
import { createNet } from "../net";
import { createGdeltSource, gdeltQuery, gdeltUrl } from "./gdelt";

const windows = [
	{ from: "2025-11-18", to: "2025-11-21" },
	{ from: "2025-11-20", to: "2025-11-24" },
	{ from: "2025-11-27", to: "2025-11-28" },
];

describe("GDELT source", () => {
	it("builds the documented artlist query", () => {
		const url = new URL(
			gdeltUrl(gdeltQuery(NVDA), { from: "2023-05-24", to: "2023-05-26" }),
		);
		expect(url.origin + url.pathname).toBe(
			"https://api.gdeltproject.org/api/v2/doc/doc",
		);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			query: '("Nvidia" OR "NVDA") sourcelang:english',
			mode: "artlist",
			format: "json",
			maxrecords: "250",
			sort: "hybridrel",
			startdatetime: "20230524000000",
			enddatetime: "20230526235959",
		});
		expect(gdeltQuery(ASML)).toBe('"ASML"');
		expect(
			gdeltQuery({ ...NVDA, ticker: "MSFT", name: "Microsoft Corporation" }),
		).toBe('("Microsoft" OR "MSFT") sourcelang:english');
	});

	it("queries only merged event windows, one request every 5 seconds, cached", async () => {
		const clock = fakeClock("2026-01-10T00:00:00Z");
		const stamps: number[] = [];
		const { fetch, calls } = fakeFetch((url) => {
			stamps.push(clock.now().getTime());
			return url.searchParams.get("startdatetime") === "20251118000000"
				? { body: fixtureJson("gdelt-NVDA-2025-11.synthetic.json") }
				: { body: "{}" };
		});
		const net = createNet({ cacheDir: await tempDir(), fetch, ...clock });
		const src = createGdeltSource({ net, windows });
		expect(await src.available(NVDA)).toBe(true);
		const rows = await src.list(NVDA, "2025-11-01", "2025-11-30");
		expect(calls).toHaveLength(2);
		expect((stamps[1] ?? 0) - (stamps[0] ?? 0)).toBeGreaterThanOrEqual(5000);
		expect(rows).toHaveLength(7);
		expect(rows[0]).toMatchObject({
			kind: "gdelt",
			publisher: "reuters.com",
			publishedAt: "2025-11-19T21:30:00Z",
			language: "en",
			snippet: "Nvidia forecasts revenue above estimates as AI demand booms",
		});
		expect(rows[0]?.text).toBeUndefined();
		await createGdeltSource({ net, windows }).list(
			NVDA,
			"2025-11-01",
			"2025-11-30",
		);
		expect(calls).toHaveLength(2);
	});

	it("retries a 429 after 10s, at most 3 times, then warns", async () => {
		const clock = fakeClock("2026-01-10T00:00:00Z");
		const { fetch, calls } = fakeFetch(() => ({
			status: 429,
			body: "Please limit requests to one every 5 seconds",
		}));
		const warnings: string[] = [];
		const net = createNet({ cacheDir: await tempDir(), fetch, ...clock });
		const src = createGdeltSource({
			net,
			windows: windows.slice(0, 1),
			warn: (m) => warnings.push(m),
		});
		expect(await src.list(NVDA, "2025-11-01", "2025-11-30")).toEqual([]);
		expect(calls).toHaveLength(4);
		expect(clock.sleeps.filter((ms) => ms === 10_000)).toHaveLength(3);
		expect(warnings[0]).toContain("HTTP 429");
	});

	it("turns a plain-text answer into a warning", async () => {
		const { fetch } = fakeFetch(() => ({
			body: "Your search contained a phrase that was too short.",
		}));
		const warnings: string[] = [];
		const net = createNet({
			cacheDir: await tempDir(),
			fetch,
			...fakeClock("2026-01-10T00:00:00Z"),
		});
		const src = createGdeltSource({
			net,
			windows: windows.slice(0, 1),
			warn: (m) => warnings.push(m),
		});
		expect(await src.list(NVDA, "2025-11-01", "2025-11-30")).toEqual([]);
		expect(warnings[0]).toContain("phrase that was too short");
	});
});

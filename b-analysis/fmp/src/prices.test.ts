import { describe, expect, it } from "vitest";
import {
	TEST_KEY,
	clock,
	endpointOf,
	fakeFetch,
	fixture,
	fixtureJson,
	listFiles,
	noSleep,
	readAll,
	tempDir,
} from "./__fixtures__/fake";
import { DAY, HOUR } from "./dates";
import { FmpCacheMissError, FmpPlanError, createFmpClient } from "./index";

type Row = { date: string };
const nvdaRows = [
	...(fixtureJson("prices-adjusted-NVDA-2023-05.json") as Row[]),
	...(fixtureJson("prices-adjusted-NVDA-2021-01.json") as Row[]),
];
const gspcRows = fixtureJson("prices-full-GSPC-2023-01.json") as Row[];

const priceRoute = (url: URL) => {
	const symbol = url.searchParams.get("symbol") ?? "";
	const from = url.searchParams.get("from") ?? "";
	const to = url.searchParams.get("to") ?? "";
	const slice = (rows: Row[]) =>
		rows.filter((r) => r.date >= from && r.date <= to);
	const ep = endpointOf(url);
	if (ep === "historical-price-eod/dividend-adjusted" && symbol === "NVDA") {
		return { body: slice(nvdaRows) };
	}
	if (ep === "historical-price-eod/full" && symbol === "^GSPC")
		return { body: slice(gspcRows) };
	return { status: 402, body: fixture("402-premium-symbol.txt") };
};

const setup = async (
	start = "2023-05-31T12:00:00Z",
	offline = false,
	dir?: string,
) => {
	const cacheDir = dir ?? (await tempDir());
	const c = clock(start);
	const f = fakeFetch(priceRoute);
	const client = createFmpClient({
		apiKey: TEST_KEY,
		cacheDir,
		offline,
		fetch: f.fetch,
		now: c.now,
		sleep: noSleep,
	});
	return { client, calls: f.calls, clock: c, cacheDir };
};

describe("dailyPrices", () => {
	it("maps dividend-adjusted fields and sorts ascending", async () => {
		const { client, calls } = await setup();
		const bars = await client.dailyPrices("NVDA", "2023-05-22", "2023-05-26");
		expect(bars.map((b) => b.date)).toEqual([
			"2023-05-22",
			"2023-05-23",
			"2023-05-24",
			"2023-05-25",
			"2023-05-26",
		]);
		expect(bars[3]).toEqual({
			date: "2023-05-25",
			open: 38.4,
			high: 39.36,
			low: 36.52,
			close: 37.86,
			adjClose: 37.86,
			volume: 1543911000,
		});
		expect(calls).toHaveLength(1);
		expect(calls[0]?.searchParams.get("from")).toBe("2023-01-01");
		expect(calls[0]?.searchParams.get("to")).toBe("2023-05-31");
	});

	it("serves the same range from cache on the second call", async () => {
		const { client, calls } = await setup();
		const first = await client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		const second = await client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		expect(second).toEqual(first);
		expect(calls).toHaveLength(1);
	});

	it("fetches a 3-year range in one call and stores 3 year chunks", async () => {
		const { client, calls, cacheDir } = await setup();
		const bars = await client.dailyPrices("NVDA", "2021-01-06", "2023-05-24");
		expect(calls).toHaveLength(1);
		expect(calls[0]?.searchParams.get("from")).toBe("2021-01-01");
		expect(bars[0]?.date).toBe("2021-01-06");
		expect(bars.at(-1)?.date).toBe("2023-05-24");
		const files = (await listFiles(cacheDir)).filter((f) =>
			f.includes("dividend-adjusted"),
		);
		expect(files.map((f) => f.split("/").pop()).sort()).toEqual([
			"2021-01-01_2021-12-31.json",
			"2022-01-01_2022-12-31.json",
			"2023-01-01_2023-12-31.json",
		]);
		expect(
			await client.dailyPrices("NVDA", "2022-03-01", "2022-06-30"),
		).toEqual([]);
		expect(calls).toHaveLength(1);
	});

	it("refreshes only the current-year chunk after its 12h TTL", async () => {
		const { client, calls, clock: c } = await setup();
		await client.dailyPrices("NVDA", "2021-01-01", "2023-05-31");
		c.advance(11 * HOUR);
		await client.dailyPrices("NVDA", "2021-01-01", "2023-05-31");
		expect(calls).toHaveLength(1);
		c.advance(2 * HOUR);
		await client.dailyPrices("NVDA", "2021-01-01", "2023-05-31");
		expect(calls).toHaveLength(2);
		expect(calls[1]?.searchParams.get("from")).toBe("2023-01-01");
	});

	it("refetches a past-year chunk that was fetched before its year ended", async () => {
		const { client, calls, clock: c } = await setup();
		await client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		c.advance(240 * DAY);
		await client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		expect(calls).toHaveLength(2);
		expect(calls[1]?.searchParams.get("to")).toBe("2023-12-31");
		c.advance(400 * DAY);
		await client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		expect(calls).toHaveLength(2);
	});

	it("offline: a miss throws without a request, a stale chunk is still served", async () => {
		const online = await setup();
		await online.client.dailyPrices("NVDA", "2023-05-01", "2023-05-31");
		const offline = await setup("2023-06-30T00:00:00Z", true, online.cacheDir);
		await expect(
			offline.client.dailyPrices("NVDA", "2021-01-01", "2021-12-31"),
		).rejects.toBeInstanceOf(FmpCacheMissError);
		expect(
			(await offline.client.dailyPrices("NVDA", "2023-05-25", "2023-05-26"))
				.length,
		).toBe(2);
		expect(offline.calls).toHaveLength(0);
	});

	it("uses historical-price-eod/full for index symbols", async () => {
		const { client, calls } = await setup("2026-11-19T12:00:00Z");
		const bars = await client.dailyPrices("^GSPC", "2023-01-01", "2023-01-05");
		expect(endpointOf(calls[0] as URL)).toBe("historical-price-eod/full");
		expect(bars.map((b) => b.date)).toEqual([
			"2023-01-03",
			"2023-01-04",
			"2023-01-05",
		]);
		expect(bars[0]?.adjClose).toBe(bars[0]?.close);
	});

	it("maps 402 to FmpPlanError, does not retry and caches it for 7 days", async () => {
		const { client, calls, clock: c } = await setup("2026-11-19T12:00:00Z");
		const err = await client
			.dailyPrices("ASML.AS", "2023-01-01", "2023-01-10")
			.catch((e) => e);
		expect(err).toBeInstanceOf(FmpPlanError);
		expect(err).toMatchObject({
			endpoint: "historical-price-eod/dividend-adjusted",
			symbol: "ASML.AS",
		});
		expect(calls).toHaveLength(1);
		await expect(
			client.dailyPrices("ASML.AS", "2020-01-01", "2020-01-10"),
		).rejects.toBeInstanceOf(FmpPlanError);
		expect(calls).toHaveLength(1);
		c.advance(8 * DAY);
		await expect(
			client.dailyPrices("ASML.AS", "2023-01-01", "2023-01-10"),
		).rejects.toBeInstanceOf(FmpPlanError);
		expect(calls).toHaveLength(2);
	});

	it("never writes the API key to the cache", async () => {
		const { client, calls, cacheDir } = await setup();
		await client.dailyPrices("NVDA", "2021-01-01", "2023-05-31");
		await client
			.dailyPrices("ASML.AS", "2023-01-01", "2023-01-10")
			.catch(() => undefined);
		expect(calls[0]?.searchParams.get("apikey")).toBe(TEST_KEY);
		const all = await readAll(cacheDir);
		expect(all).toContain("symbol=NVDA");
		expect(all).not.toContain(TEST_KEY);
		expect(all).not.toContain("apikey");
	});
});

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	TEST_KEY,
	clock,
	endpointOf,
	fakeFetch,
	fixtureJson,
	noSleep,
	tempDir,
} from "./__fixtures__/fake";
import { HOUR } from "./dates";
import { FmpCacheMissError, articleTickers, createFmpClient } from "./index";
import type { FmpArticle } from "./schemas";

const real = [
	...(fixtureJson("fmp-articles-recent.json") as FmpArticle[]),
	...(fixtureJson("fmp-articles-old.json") as FmpArticle[]),
].sort((a, b) => b.date.localeCompare(a.date));

const fresh = (n: number): FmpArticle[] =>
	Array.from({ length: n }, (_, i) => ({
		...(real[0] as FmpArticle),
		title: `New ${i}`,
		date: `2026-11-20 0${i}:00:00`,
		tickers: "NASDAQ:NVDA",
		link: `https://financialmodelingprep.com/market-news/new-${i}`,
	})).reverse();

const setup = async (offline = false, dir?: string) => {
	const feed = { rows: [...real] };
	const cacheDir = dir ?? (await tempDir());
	const c = clock("2026-11-19T12:00:00Z");
	const f = fakeFetch((url) => {
		if (endpointOf(url) !== "fmp-articles") return undefined;
		const page = Number(url.searchParams.get("page"));
		const limit = Number(url.searchParams.get("limit"));
		return { body: feed.rows.slice(page * limit, page * limit + limit) };
	});
	const client = createFmpClient({
		apiKey: TEST_KEY,
		cacheDir,
		offline,
		articlesPageSize: 3,
		fetch: f.fetch,
		now: c.now,
		sleep: noSleep,
	});
	const pages = () => f.calls.map((u) => Number(u.searchParams.get("page")));
	return { client, feed, pages, clock: c, cacheDir };
};

describe("fmp-articles", () => {
	it("parses exchange-prefixed tickers", () => {
		expect(articleTickers("NASDAQ:NVDA")).toEqual(["NVDA"]);
		expect(articleTickers("STOCK:nvda, NYSE:A")).toEqual(["NVDA", "A"]);
		expect(articleTickers("RML")).toEqual(["RML"]);
	});

	it("crawls back until the oldest date is before `until` and indexes by link", async () => {
		const { client, pages, cacheDir } = await setup();
		const result = await client.crawlFmpArticles("2025-11-14");
		expect(pages()).toEqual([0, 1, 2]);
		expect(result).toMatchObject({
			articles: 9,
			oldest: "2025-11-13",
			newest: "2026-11-19",
			complete: false,
		});
		const index = JSON.parse(
			await readFile(
				join(cacheDir, "fmp", "fmp-articles", "index.json"),
				"utf8",
			),
		);
		const nvda = Object.entries(index.articles).find(([, a]) =>
			(a as { tickers: string[] }).tickers.includes("WMT"),
		);
		expect(nvda?.[0]).toMatch(
			/^https:\/\/financialmodelingprep\.com\/market-news\//,
		);
		await readFile(
			join(cacheDir, "fmp", "fmp-articles", "page-2.json"),
			"utf8",
		);
	});

	it("fmpArticles reads from the index with full content, filtered by ticker", async () => {
		const { client, pages } = await setup();
		await client.crawlFmpArticles("2025-01-01");
		const before = pages().length;
		const rows = await client.fmpArticles("nvda", "2025-11-01", "2025-11-30");
		expect(rows).toHaveLength(1);
		expect(rows[0]?.tickers).toBe("STOCK:NVDA");
		expect(rows[0]?.content.length).toBeGreaterThan(50);
		expect(pages().length).toBe(before);
	});

	it("refreshes the head after 12h and stops at the first known article", async () => {
		const { client, feed, pages, clock: c } = await setup();
		await client.crawlFmpArticles("2026-01-01");
		feed.rows = [...fresh(2), ...feed.rows];
		c.advance(13 * HOUR);
		const before = pages().length;
		const rows = await client.fmpArticles("NVDA", "2026-11-20", "2026-11-20");
		expect(pages().slice(before)).toEqual([0]);
		expect(rows.map((r) => r.title)).toEqual(["New 0", "New 1"]);
	});

	it("resumes the backward crawl after pages shifted", async () => {
		const { client, feed, pages } = await setup();
		await client.crawlFmpArticles("2026-11-19");
		expect(pages()).toEqual([0]);
		feed.rows = [...fresh(4), ...feed.rows];
		const before = pages().length;
		const result = await client.crawlFmpArticles("2025-01-01");
		const run = pages().slice(before);
		expect(new Set(run).size).toBe(run.length);
		expect(result).toMatchObject({
			articles: 16,
			complete: true,
			oldest: "2025-11-13",
		});
	});

	it("offline: throws a cache miss when the index does not reach `from`", async () => {
		const { client, pages } = await setup(true);
		await expect(
			client.fmpArticles("NVDA", "2025-11-01", "2025-11-30"),
		).rejects.toBeInstanceOf(FmpCacheMissError);
		expect(pages()).toHaveLength(0);
	});
});

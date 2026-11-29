import { describe, expect, it } from "vitest";
import {
	type Route,
	TEST_KEY,
	clock,
	endpointOf,
	fakeFetch,
	fixture,
	fixtureJson,
	noSleep,
	tempDir,
} from "./__fixtures__/fake";
import { DAY } from "./dates";
import { FmpPlanError, createFmpClient } from "./index";

const setup = async (route: Route) => {
	const c = clock("2026-11-19T12:00:00Z");
	const f = fakeFetch(route);
	const client = createFmpClient({
		apiKey: TEST_KEY,
		cacheDir: await tempDir(),
		fetch: f.fetch,
		now: c.now,
		sleep: noSleep,
	});
	return { client, calls: f.calls, clock: c };
};

const restricted = {
	status: 402,
	body: fixture("402-restricted-endpoint.txt"),
};

describe("non-ranged endpoints", () => {
	it("caches profile for 7 days", async () => {
		const {
			client,
			calls,
			clock: c,
		} = await setup(() => ({ body: fixtureJson("profile-ASML.json") }));
		expect((await client.profile("ASML")).exchange).toBe("NASDAQ");
		c.advance(6 * DAY);
		await client.profile("ASML");
		expect(calls).toHaveLength(1);
		c.advance(2 * DAY);
		await client.profile("ASML");
		expect(calls).toHaveLength(2);
	});

	it("falls back to limit=5 for earnings on the free plan", async () => {
		const { client, calls } = await setup((url) =>
			url.searchParams.get("limit") === "5"
				? { body: fixtureJson("earnings-NVDA.json") }
				: { status: 402, body: fixture("402-premium-query-parameter.txt") },
		);
		const rows = await client.earnings("NVDA");
		expect(rows.map((r) => r.date)).toEqual([
			"2026-08-26",
			"2026-11-17",
			"2027-02-24",
		]);
		expect(rows[2]?.epsActual).toBeNull();
		await client.earnings("NVDA");
		expect(calls.map((u) => u.searchParams.get("limit"))).toEqual([
			"1000",
			"5",
		]);
	});

	it("returns splits, grades and estimates ascending by date", async () => {
		const { client } = await setup((url) => {
			const ep = endpointOf(url);
			if (ep === "splits") return { body: fixtureJson("splits-NVDA.json") };
			if (ep === "grades-historical")
				return { body: fixtureJson("grades-historical-NVDA.json") };
			if (ep === "analyst-estimates")
				return { body: fixtureJson("analyst-estimates-NVDA-annual.json") };
			return undefined;
		});
		expect((await client.splits("NVDA")).map((s) => s.date)).toEqual([
			"2007-09-11",
			"2021-07-20",
			"2024-06-10",
		]);
		expect((await client.gradesHistorical("NVDA"))[1]?.analystRatingsBuy).toBe(
			49,
		);
		expect((await client.analystEstimates("NVDA", "annual"))[0]?.date).toBe(
			"2030-01-25",
		);
	});
});

describe("paid-plan endpoints", () => {
	it("stockNews paginates within a span and slices by date", async () => {
		const [template] = fixtureJson("news-stock.synthetic.json") as Record<
			string,
			unknown
		>[];
		const page0 = Array.from({ length: 250 }, (_, i) => ({
			...template,
			publishedDate: `2023-05-${String(1 + (i % 28)).padStart(2, "0")} 10:00:00`,
			url: `https://example.com/${i}`,
		}));
		const { client, calls } = await setup((url) =>
			endpointOf(url) === "news/stock"
				? {
						body:
							url.searchParams.get("page") === "0" ? page0 : page0.slice(0, 1),
					}
				: undefined,
		);
		const rows = await client.stockNews("NVDA", "2023-05-01", "2023-05-02");
		expect(calls).toHaveLength(2);
		expect(calls[0]?.searchParams.get("symbols")).toBe("NVDA");
		expect(new Set(rows.map((r) => r.publishedDate.slice(0, 10)))).toEqual(
			new Set(["2023-05-01", "2023-05-02"]),
		);
		await client.stockNews("NVDA", "2023-05-10", "2023-05-20");
		expect(calls).toHaveLength(2);
	});

	it("news, press releases, price targets and the calendar are 402 on free and negative-cached", async () => {
		const { client, calls } = await setup(() => restricted);
		for (let i = 0; i < 2; i++) {
			await expect(
				client.stockNews("NVDA", "2023-05-20", "2023-05-30"),
			).rejects.toBeInstanceOf(FmpPlanError);
			await expect(
				client.pressReleases("NVDA", "2023-05-20", "2023-05-30"),
			).rejects.toBeInstanceOf(FmpPlanError);
			await expect(client.priceTargetNews("NVDA")).rejects.toBeInstanceOf(
				FmpPlanError,
			);
			await expect(
				client.economicCalendar("2023-05-01", "2023-05-03"),
			).rejects.toBeInstanceOf(FmpPlanError);
		}
		expect(calls).toHaveLength(4);
	});

	it("parses the price-target and economic-calendar shapes", async () => {
		const { client } = await setup((url) => {
			const ep = endpointOf(url);
			if (ep === "price-target-news")
				return { body: fixtureJson("price-target-news.synthetic.json") };
			if (ep === "economic-calendar")
				return { body: fixtureJson("economic-calendar.synthetic.json") };
			return undefined;
		});
		expect((await client.priceTargetNews("NVDA"))[0]?.priceTarget).toBe(500);
		expect(
			(await client.economicCalendar("2023-05-01", "2023-05-31"))[0]?.event,
		).toContain("CPI");
	});
});

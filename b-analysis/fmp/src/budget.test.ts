import { describe, expect, it } from "vitest";
import {
	TEST_KEY,
	clock,
	fakeFetch,
	fixtureJson,
	tempDir,
} from "./__fixtures__/fake";
import { DAY } from "./dates";
import { FmpBudgetError, createFmpClient } from "./index";

const route = (url: URL) => {
	const symbol = url.searchParams.get("symbol");
	return {
		body: (fixtureJson("profile-AAPL.json") as object[]).map((p) => ({
			...p,
			symbol,
		})),
	};
};

describe("daily call budget", () => {
	it("stops at the limit, persists across clients and resets the next UTC day", async () => {
		const cacheDir = await tempDir();
		const c = clock("2026-11-19T23:00:00Z");
		const f = fakeFetch(route);
		const make = () =>
			createFmpClient({
				apiKey: TEST_KEY,
				cacheDir,
				dailyLimit: 2,
				fetch: f.fetch,
				now: c.now,
			});
		const client = make();
		expect(await client.budget()).toEqual({
			date: "2026-11-19",
			calls: 0,
			limit: 2,
		});
		await client.profile("AAPL");
		await client.profile("NVDA");
		await client.profile("AAPL");
		const err = await client.profile("ASML").catch((e) => e);
		expect(err).toBeInstanceOf(FmpBudgetError);
		expect(err).toMatchObject({ endpoint: "profile", calls: 2, limit: 2 });
		expect(f.calls).toHaveLength(2);

		expect(await make().budget()).toEqual({
			date: "2026-11-19",
			calls: 2,
			limit: 2,
		});
		await expect(make().profile("ASML")).rejects.toBeInstanceOf(FmpBudgetError);

		c.advance(DAY / 12);
		const tomorrow = make();
		await tomorrow.profile("ASML");
		expect(await tomorrow.budget()).toEqual({
			date: "2026-11-20",
			calls: 1,
			limit: 2,
		});
	});
});

import { describe, expect, it, vi } from "vitest";
import {
	type Reply,
	TEST_KEY,
	fakeFetch,
	fixture,
	fixtureJson,
	tempDir,
} from "./__fixtures__/fake";
import {
	FmpAuthError,
	FmpHttpError,
	FmpPlanError,
	createFmpClient,
} from "./index";

const withReplies = async (
	replies: Reply[],
	apiKey: string | undefined = TEST_KEY,
) => {
	const queue = [...replies];
	const f = fakeFetch(() => queue.shift());
	const sleep = vi.fn(async () => {});
	const client = createFmpClient({
		apiKey,
		cacheDir: await tempDir(),
		fetch: f.fetch,
		sleep,
	});
	return { client, calls: f.calls, sleep };
};

const profile = fixtureJson("profile-AAPL.json");

describe("network behaviour", () => {
	it("retries a 429 and then succeeds", async () => {
		const { client, calls, sleep } = await withReplies([
			{ status: 429, body: "Limit Reach" },
			{ body: profile },
		]);
		expect((await client.profile("AAPL")).companyName).toBe("Apple Inc.");
		expect(calls).toHaveLength(2);
		expect(sleep).toHaveBeenCalledWith(500);
	});

	it("fails immediately on a 404", async () => {
		const { client, calls } = await withReplies([
			{ status: 404, body: "Not found" },
			{ body: profile },
		]);
		await expect(client.profile("AAPL")).rejects.toBeInstanceOf(FmpHttpError);
		expect(calls).toHaveLength(1);
	});

	it("gives up after 3 tries on 5xx", async () => {
		const { client, calls } = await withReplies([
			{ status: 500, body: "x" },
			{ status: 502, body: "x" },
			{ status: 503, body: "x" },
			{ body: profile },
		]);
		await expect(client.profile("AAPL")).rejects.toMatchObject({ status: 503 });
		expect(calls).toHaveLength(3);
	});

	it("maps 401 to FmpAuthError naming the endpoint, without retry", async () => {
		const { client, calls } = await withReplies([
			{ status: 401, body: { "Error Message": "Invalid API KEY." } },
		]);
		const err = await client.splits("NVDA").catch((e) => e);
		expect(err).toBeInstanceOf(FmpAuthError);
		expect(err.message).toContain("splits");
		expect(err.message).not.toContain(TEST_KEY);
		expect(calls).toHaveLength(1);
	});

	it("refuses to fetch without an API key", async () => {
		const { client, calls } = await withReplies([{ body: profile }], "");
		await expect(client.profile("AAPL")).rejects.toBeInstanceOf(FmpAuthError);
		expect(calls).toHaveLength(0);
	});

	it.each([
		"402-restricted-endpoint.txt",
		"402-premium-query-parameter.txt",
		"402-premium-symbol.txt",
	])("maps the 402 body %s to FmpPlanError", async (name) => {
		const { client, calls } = await withReplies([
			{ status: 402, body: fixture(name) },
		]);
		await expect(client.gradesHistorical("NVDA")).rejects.toBeInstanceOf(
			FmpPlanError,
		);
		expect(calls).toHaveLength(1);
	});
});

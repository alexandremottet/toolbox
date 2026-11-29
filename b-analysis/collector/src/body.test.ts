import { describe, expect, it } from "vitest";
import { fakeClock, fakeFetch, fixture, tempDir } from "./__fixtures__/fake";
import { fetchArticleBody } from "./body";

const route = (url: URL) => {
	if (url.pathname === "/robots.txt") return { status: 404, body: "" };
	if (url.pathname === "/article")
		return { body: fixture("publisher-article.synthetic.html") };
	if (url.pathname === "/paywall")
		return { body: fixture("publisher-paywall.synthetic.html") };
	if (url.pathname === "/forbidden") return { status: 403, body: "no bots" };
	if (url.pathname === "/flaky") return { status: 500, body: "oops" };
	return undefined;
};

describe("fetchArticleBody", () => {
	it("extracts the article text with Readability", async () => {
		const { fetch } = fakeFetch(route);
		const res = await fetchArticleBody("https://news.example.com/article", {
			cacheDir: await tempDir(),
			fetch,
			...fakeClock("2026-01-10T00:00:00Z"),
		});
		expect(res.status).toBe("ok");
		expect(res.text).toContain(
			"Nvidia on Wednesday forecast fourth-quarter revenue",
		);
		expect(res.text).not.toContain("window.ads");
		expect(res.text).not.toContain("All quotes delayed");
	});

	it("marks short or walled pages as paywall and 403 as blocked, and never re-fetches them", async () => {
		const cacheDir = await tempDir();
		const { fetch, calls } = fakeFetch(route);
		const opts = { cacheDir, fetch, ...fakeClock("2026-01-10T00:00:00Z") };
		expect(
			(await fetchArticleBody("https://news.example.com/paywall", opts)).status,
		).toBe("paywall");
		expect(
			(await fetchArticleBody("https://news.example.com/forbidden", opts))
				.status,
		).toBe("blocked");
		const before = calls.length;
		expect(
			(await fetchArticleBody("https://news.example.com/paywall", opts))
				.fromCache,
		).toBe(true);
		expect(
			(await fetchArticleBody("https://news.example.com/forbidden", opts))
				.fromCache,
		).toBe(true);
		expect(calls.length).toBe(before);
	});

	it("retries an error entry on the next run, but not offline", async () => {
		const cacheDir = await tempDir();
		const { fetch, calls } = fakeFetch(route);
		const clock = fakeClock("2026-01-10T00:00:00Z");
		expect(
			(
				await fetchArticleBody("https://news.example.com/flaky", {
					cacheDir,
					fetch,
					...clock,
				})
			).status,
		).toBe("error");
		const n = calls.length;
		await fetchArticleBody("https://news.example.com/flaky", {
			cacheDir,
			fetch,
			...clock,
		});
		expect(calls.length).toBe(n + 1);
		const offline = await fetchArticleBody("https://news.example.com/flaky", {
			cacheDir,
			fetch,
			offline: true,
			...clock,
		});
		expect(offline.status).toBe("error");
		expect(calls.length).toBe(n + 1);
	});

	it("spaces requests to one host at least 1s apart", async () => {
		const cacheDir = await tempDir();
		const clock = fakeClock("2026-01-10T00:00:00Z");
		const stamps: number[] = [];
		const { fetch } = fakeFetch((url) => {
			stamps.push(clock.now().getTime());
			return (
				route(url) ?? { body: fixture("publisher-article.synthetic.html") }
			);
		});
		const { createBodyFetcher } = await import("./body");
		const { createNet } = await import("./net");
		const get = createBodyFetcher(createNet({ cacheDir, fetch, ...clock }));
		await Promise.all(
			["a", "b", "c"].map((p) => get(`https://slow.example.com/${p}`)),
		);
		for (let i = 1; i < stamps.length; i++)
			expect((stamps[i] ?? 0) - (stamps[i - 1] ?? 0)).toBeGreaterThanOrEqual(
				1000,
			);
	});
});

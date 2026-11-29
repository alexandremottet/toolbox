import { describe, expect, it } from "vitest";
import { fakeClock, fakeFetch, fixture, tempDir } from "./__fixtures__/fake";
import { fetchArticleBody } from "./body";
import { isAllowed, parseRobots } from "./robots";

const ROBOTS = `# comment
User-agent: Googlebot
Disallow:

User-agent: *
Disallow: /news/
Allow: /news/public/
Disallow: /*.pdf$

User-agent: b-analysis
User-agent: other
Disallow: /private
`;

describe("robots.txt", () => {
	it("uses the group naming us, else the * group", () => {
		const ours = parseRobots(ROBOTS);
		expect(isAllowed(ours, "/private/x")).toBe(false);
		expect(isAllowed(ours, "/news/a")).toBe(true);
		const generic = parseRobots(ROBOTS, "somebot");
		expect(isAllowed(generic, "/news/a")).toBe(false);
		expect(isAllowed(generic, "/news/public/a")).toBe(true);
		expect(isAllowed(generic, "/files/a.pdf")).toBe(false);
		expect(isAllowed(generic, "/files/a.pdf?x=1")).toBe(true);
	});

	it("never fetches a disallowed page, and caches robots per host", async () => {
		const cacheDir = await tempDir();
		const clock = fakeClock("2026-01-10T00:00:00Z");
		const { fetch, calls } = fakeFetch((url) => {
			if (url.pathname === "/robots.txt")
				return { body: "User-agent: *\nDisallow: /news/\n" };
			return { body: fixture("publisher-article.synthetic.html") };
		});
		const opts = { cacheDir, fetch, ...clock };
		const blocked = await fetchArticleBody(
			"https://blocked.example.com/news/a",
			opts,
		);
		expect(blocked.status).toBe("blocked");
		const ok = await fetchArticleBody(
			"https://blocked.example.com/markets/b",
			opts,
		);
		expect(ok.status).toBe("ok");
		await fetchArticleBody("https://blocked.example.com/news/c", opts);
		expect(calls.map((c) => c.url.pathname)).toEqual([
			"/robots.txt",
			"/markets/b",
		]);
		expect(
			calls.every(
				(c) =>
					c.headers.get("user-agent") === "b-analysis/0.1 (+personal research)",
			),
		).toBe(true);
	});

	it("treats a missing robots.txt as allow all", async () => {
		const cacheDir = await tempDir();
		const { fetch } = fakeFetch((url) =>
			url.pathname === "/robots.txt"
				? { status: 404, body: "" }
				: { body: fixture("publisher-article.synthetic.html") },
		);
		const res = await fetchArticleBody("https://open.example.com/a", {
			cacheDir,
			fetch,
			...fakeClock("2026-01-10T00:00:00Z"),
		});
		expect(res.status).toBe("ok");
	});
});

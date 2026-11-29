import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppOptions } from "../app";

export const fixture = (name: string): string =>
	readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

export const fixtureJson = (name: string): unknown => JSON.parse(fixture(name));

export const tempDir = (): Promise<string> =>
	mkdtemp(join(tmpdir(), "bana-cli-"));

/** Deterministic noise in [-1, 1) */
const rng = (seed: number) => {
	let s = seed >>> 0;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 2 ** 31 - 1;
	};
};

const DAY = 86_400_000;
const ORIGIN = Date.UTC(2015, 0, 1);
const END = Date.UTC(2027, 11, 31);

/** Planted NVDA sessions (abnormal vs SPY) that the move detector must find. */
export const NVDA_JUMPS: Record<string, number> = {
	"2025-01-27": -0.13,
	"2025-04-09": 0.11,
	"2025-11-20": 0.08,
	"2026-03-10": 0.07,
	"2026-08-27": -0.09,
	"2026-11-18": 0.06,
};

type Bar = { date: string; close: number };

const series = (symbol: string): Bar[] => {
	const market = rng(7);
	const own = rng(symbol === "SPY" ? 11 : 23);
	const bars: Bar[] = [];
	let spy = 300;
	let px = symbol === "SPY" ? 300 : 20;
	for (let t = ORIGIN; t <= END; t += DAY) {
		const d = new Date(t);
		if ([0, 6].includes(d.getUTCDay())) continue;
		const date = d.toISOString().slice(0, 10);
		const m = 0.0003 + 0.008 * market();
		spy *= 1 + m;
		if (symbol === "SPY") bars.push({ date, close: spy });
		else {
			const drift =
				date >= "2025-05-01" && date <= "2025-09-30" ? 0.004 : 0.0005;
			px *= 1 + 1.4 * m + drift + 0.012 * own() + (NVDA_JUMPS[date] ?? 0);
			bars.push({ date, close: px });
		}
	}
	return bars;
};

const memo = new Map<string, Bar[]>();

/** FMP dividend-adjusted rows, newest first, like the real endpoint */
export const adjustedBars = (symbol: string, from: string, to: string) => {
	let all = memo.get(symbol);
	if (!all) {
		all = series(symbol);
		memo.set(symbol, all);
	}
	return all
		.filter((b) => b.date >= from && b.date <= to)
		.map((b) => ({
			symbol,
			date: b.date,
			adjOpen: b.close,
			adjHigh: b.close * 1.01,
			adjLow: b.close * 0.99,
			adjClose: b.close,
			volume: 1e7,
		}))
		.reverse();
};

const NVDA_FOLDER = "/Archives/edgar/data/1045810/000104581025000228";

export type Reply = { status?: number; body: unknown; contentType?: string };

export const route = (url: URL): Reply | undefined => {
	const restricted = {
		status: 402,
		body: fixture("402-restricted-endpoint.txt"),
	};
	if (url.host === "financialmodelingprep.com") {
		const ep = url.pathname.replace("/stable/", "");
		const q = (k: string) => url.searchParams.get(k) ?? "";
		if (ep === "profile")
			return q("symbol") === "NVDA"
				? { body: fixtureJson("profile-NVDA.synthetic.json") }
				: restricted;
		if (ep === "historical-price-eod/dividend-adjusted")
			return ["NVDA", "SPY"].includes(q("symbol"))
				? { body: adjustedBars(q("symbol"), q("from"), q("to")) }
				: restricted;
		if (ep === "splits") return { body: fixtureJson("splits-NVDA.json") };
		if (ep === "earnings")
			return q("limit") === "5"
				? { body: fixtureJson("earnings-NVDA.json") }
				: { status: 402, body: "Premium Query Parameter: limit" };
		if (ep === "grades-historical")
			return { body: fixtureJson("grades-historical-NVDA.json") };
		if (ep === "analyst-estimates")
			return { body: fixtureJson("analyst-estimates-NVDA-annual.json") };
		if (ep === "fmp-articles") {
			const page = q("page");
			if (page === "0")
				return { body: fixtureJson("fmp-articles-recent.json") };
			if (page === "1") return { body: fixtureJson("fmp-articles-old.json") };
			return { body: [] };
		}
		return restricted;
	}
	if (url.host === "data.sec.gov")
		return {
			body: fixtureJson("sec-submissions-NVDA.json"),
			contentType: "application/json",
		};
	if (url.host === "www.sec.gov") {
		if (url.pathname === `${NVDA_FOLDER}/nvda-20251119.htm`)
			return { body: fixture("sec-8k-cover.synthetic.htm") };
		if (url.pathname === `${NVDA_FOLDER}/index.json`)
			return { body: fixtureJson("sec-filing-index.synthetic.json") };
		if (url.pathname === `${NVDA_FOLDER}/nvda-ex99_1.htm`)
			return { body: fixture("sec-ex99.synthetic.htm") };
		return undefined;
	}
	if (url.host === "api.gdeltproject.org") {
		const start = url.searchParams.get("startdatetime") ?? "";
		return start.startsWith("202511")
			? { body: fixtureJson("gdelt-NVDA-2025-11.synthetic.json") }
			: { body: { articles: [] } };
	}
	if (url.pathname === "/robots.txt") return { status: 404, body: "" };
	return { body: fixture("publisher-article.synthetic.html") };
};

export type Call = { url: URL };

export const fakeFetch = (r: (url: URL) => Reply | undefined = route) => {
	const calls: Call[] = [];
	const fn = (async (input: string | URL | Request) => {
		const url = new URL(input instanceof Request ? input.url : input);
		calls.push({ url });
		const reply = r(url) ?? { status: 404, body: "not found" };
		const body =
			typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
		return new Response(body, {
			status: reply.status ?? 200,
			headers: { "content-type": reply.contentType ?? "text/html" },
		});
	}) as typeof fetch;
	return { fetch: fn, calls };
};

/** Clock whose sleep advances time, so rate gates (GDELT: 1 request / 5 s) never wait. */
export const fakeClock = (iso: string) => {
	let t = new Date(iso).getTime();
	return {
		now: () => new Date(t),
		sleep: async (ms: number) => {
			t += ms;
		},
		set: (next: string) => {
			t = new Date(next).getTime();
		},
	};
};

export type Captured = { out: string; err: string };

export const captureIo = () => {
	const c: Captured = { out: "", err: "" };
	const io: NonNullable<AppOptions["io"]> = {
		out: (s) => {
			c.out += s;
		},
		err: (s) => {
			c.err += s;
		},
	};
	return { io, c };
};

import { sha1 } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { HOUR, cached } from "../cache";
import { clipWindows, gdeltToIso, shiftDate } from "../dates";
import { type Gate, createGate } from "../gate";
import { type Net, errorMessage } from "../net";
import type { DateWindow, NewsSource, RawArticle, StockRef } from "../types";
import { getText } from "./http";

export const GDELT_URL = "https://api.gdeltproject.org/api/v2/doc/doc";

export const GDELT_QUERIES: Record<string, string> = {
	NVDA: '("Nvidia" OR "NVDA") sourcelang:english',
	ASML: '"ASML"',
	AAPL: '("Apple Inc" OR "AAPL" OR "Tim Cook" OR iPhone)',
};

const LANGS: Record<string, string> = {
	english: "en",
	german: "de",
	french: "fr",
	dutch: "nl",
	spanish: "es",
	italian: "it",
	japanese: "ja",
	chinese: "zh",
	korean: "ko",
};

const ArticleSchema = z
	.object({
		url: z.string(),
		title: z.string(),
		seendate: z.string(),
		domain: z.string().optional(),
		language: z.string().optional(),
		sourcecountry: z.string().optional(),
	})
	.passthrough();
const ResponseSchema = z.object({
	articles: z.array(ArticleSchema).default([]),
});
type GdeltRow = z.infer<typeof ArticleSchema>;

const companyName = (name: string): string =>
	name
		.replace(
			/[,.]?\s+(inc|incorporated|corp|corporation|co|ltd|plc|n\.?v|s\.?a|holding|holdings)\.?$/i,
			"",
		)
		.trim();

export const gdeltQuery = (stock: StockRef): string =>
	stock.newsQuery ??
	GDELT_QUERIES[stock.ticker.toUpperCase()] ??
	`("${companyName(stock.name)}" OR "${stock.ticker}") sourcelang:english`;

const stamp = (date: string, end: boolean) =>
	`${date.replace(/-/g, "")}${end ? "235959" : "000000"}`;

export const gdeltUrl = (query: string, w: DateWindow): string => {
	const qs = new URLSearchParams({
		query,
		mode: "artlist",
		format: "json",
		maxrecords: "250",
		sort: "hybridrel",
		startdatetime: stamp(w.from, false),
		enddatetime: stamp(w.to, true),
	});
	return `${GDELT_URL}?${qs.toString()}`;
};

const toRaw = (r: GdeltRow): RawArticle => {
	const lang = r.language?.toLowerCase();
	return {
		url: r.url,
		title: r.title.trim(),
		publisher: r.domain ?? new URL(r.url).host,
		publishedAt: gdeltToIso(r.seendate),
		snippet: r.title.trim(),
		kind: "gdelt",
		language: lang ? (LANGS[lang] ?? lang) : undefined,
	};
};

export type GdeltSourceOptions = {
	net: Net;
	windows?: DateWindow[];
	gate?: Gate;
	warn?: (message: string) => void;
};

export const createGdeltSource = (opts: GdeltSourceOptions): NewsSource => {
	const { net } = opts;
	const warn = opts.warn ?? (() => {});
	// GDELT answers 429 to anything faster than one request every 5 seconds.
	const gate = opts.gate ?? createGate(1, 5000, net);

	const fetchWindow = (query: string, w: DateWindow) => {
		const today = net.now().toISOString().slice(0, 10);
		const settled = w.to < shiftDate(today, -3);
		return cached({
			path: `${net.cacheDir}/gdelt/${sha1(`${query}|${w.from}|${w.to}`)}.json`,
			ttlMs: settled ? Number.POSITIVE_INFINITY : 6 * HOUR,
			schema: ResponseSchema,
			now: net.now,
			offline: net.offline,
			load: async () => {
				const body = await getText(net, gdeltUrl(query, w), {
					gate,
					headers: { "User-Agent": "b-analysis/0.1" },
					retries: 3,
					retryDelayMs: () => 10_000,
				});
				const trimmed = body.trim();
				if (trimmed === "" || trimmed === "{}") return { articles: [] };
				let json: unknown;
				try {
					json = JSON.parse(trimmed);
				} catch {
					throw new Error(`GDELT: ${trimmed.slice(0, 160)}`);
				}
				return ResponseSchema.parse(json);
			},
		});
	};

	return {
		id: "gdelt",
		available: async () =>
			opts.windows !== undefined && opts.windows.length > 0,
		async list(stock, from, to) {
			if (!opts.windows) return [];
			const query = gdeltQuery(stock);
			const out = new Map<string, RawArticle>();
			for (const w of clipWindows(opts.windows, from, to)) {
				let res: z.infer<typeof ResponseSchema>;
				try {
					res = await fetchWindow(query, w);
				} catch (e) {
					warn(`gdelt: window ${w.from}..${w.to} failed: ${errorMessage(e)}`);
					continue;
				}
				for (const r of res.articles) {
					if (/^\d{8}T\d{6}Z$/.test(r.seendate)) out.set(r.url, toRaw(r));
				}
			}
			return [...out.values()].sort((a, b) =>
				a.publishedAt.localeCompare(b.publishedAt),
			);
		},
	};
};

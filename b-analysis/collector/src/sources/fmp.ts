import type { Stock } from "@toolbox/b-analysis-core";
import {
	type FmpClient,
	type FmpNews,
	FmpPlanError,
} from "@toolbox/b-analysis-fmp";
import { localToIso } from "../dates";
import { htmlToText, snippetOf } from "../text";
import type { NewsSource, RawArticle } from "../types";

// FMP timestamps carry no zone; they are US Eastern.
export const FMP_TIMEZONE = "America/New_York";

const hostOf = (url: string): string => {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return "unknown";
	}
};

export const createFmpArticleSource = (fmp: FmpClient): NewsSource => ({
	id: "fmp_article",
	available: async () => true,
	async list(stock, from, to) {
		const rows = await fmp.fmpArticles(stock.ticker, from, to);
		return rows.map((a): RawArticle => {
			const text = htmlToText(a.content);
			return {
				url: a.link,
				title: a.title,
				publisher: a.site ?? "Financial Modeling Prep",
				publishedAt: localToIso(a.date, FMP_TIMEZONE),
				text,
				snippet: snippetOf(text),
				kind: "fmp_article",
				language: "en",
			};
		});
	},
});

const newsToRaw =
	(kind: "fmp_news" | "fmp_press") =>
	(n: FmpNews): RawArticle => {
		const text = n.text ? htmlToText(n.text) : undefined;
		return {
			url: n.url,
			title: n.title,
			publisher: n.publisher ?? n.site ?? hostOf(n.url),
			publishedAt: localToIso(n.publishedDate, FMP_TIMEZONE),
			text: text || undefined,
			snippet: text ? snippetOf(text) : n.title,
			kind,
			language: "en",
		};
	};

const planGated = (
	id: "fmp_news" | "fmp_press",
	load: (stock: Stock, from: string, to: string) => Promise<FmpNews[]>,
): NewsSource => {
	// FMP caches the 402 for 7 days, so asking again costs no call; we only learn it on the first list().
	const source: NewsSource = {
		id,
		available: async () => source.unavailableReason === undefined,
		async list(stock, from, to) {
			try {
				return (await load(stock, from, to)).map(newsToRaw(id));
			} catch (e) {
				if (!(e instanceof FmpPlanError)) throw e;
				source.unavailableReason = `${id}: not included in the FMP plan (${e.endpoint})`;
				return [];
			}
		},
	};
	return source;
};

export const createFmpNewsSource = (fmp: FmpClient): NewsSource =>
	planGated("fmp_news", (s, from, to) => fmp.stockNews(s.fmpSymbol, from, to));

export const createFmpPressSource = (fmp: FmpClient): NewsSource =>
	planGated("fmp_press", (s, from, to) =>
		fmp.pressReleases(s.fmpSymbol, from, to),
	);

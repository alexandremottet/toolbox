import type { Article } from "@toolbox/b-analysis-collector";
import { reputation } from "@toolbox/b-analysis-collector";
import type { Source } from "@toolbox/b-analysis-core";
import {
	type MarketSpec,
	addCalendarDays,
	localDateTime,
	reactionSession,
} from "@toolbox/b-analysis-quant";
import { FORCED_ITEMS } from "./plan";

export const BEFORE_DAYS = 30;
export const MAX_EXPLAIN_ARTICLES = 8;
export const EXPLAIN_WORDS = 1500;
export const PREDICT_WORDS = 800;

export interface Placed {
	article: Article;
	/** first session that could react to the article */
	session: string;
	localDate: string;
}

export const placeArticles = (
	news: Article[],
	market: MarketSpec,
	days: string[],
): Placed[] =>
	news.map((article) => ({
		article,
		session: reactionSession(article.publishedAt, market, days),
		localDate: localDateTime(article.publishedAt, market.tz).date,
	}));

/**
 * Before = could only have been read before the session reacted (its own reaction session is
 * earlier), within 30 days: used for predictions. Around = published in [session-1d, session+3d]:
 * used for the explanation only.
 */
export const splitArticles = (placed: Placed[], session: string) => {
	const beforeFrom = addCalendarDays(session, -BEFORE_DAYS);
	const aroundFrom = addCalendarDays(session, -1);
	const aroundTo = addCalendarDays(session, 3);
	return {
		before: placed.filter(
			(p) => p.session < session && p.localDate >= beforeFrom,
		),
		around: placed.filter(
			(p) => p.localDate >= aroundFrom && p.localDate <= aroundTo,
		),
	};
};

const rank = (a: Article): number => {
	const filing = a.kind === "sec_filing";
	const key =
		filing &&
		(a.items ?? []).some((i) =>
			(FORCED_ITEMS as readonly string[]).includes(i),
		);
	return (
		(key ? 100 : filing ? 50 : 0) +
		(a.body ? 10 : 0) +
		(a.kind === "other" ? 0 : reputation({ ...a, kind: a.kind }))
	);
};

export const pickExplainArticles = (around: Placed[]): Article[] =>
	[...around]
		.sort(
			(x, y) =>
				rank(y.article) - rank(x.article) ||
				x.article.publishedAt.localeCompare(y.article.publishedAt),
		)
		.slice(0, MAX_EXPLAIN_ARTICLES)
		.map((p) => p.article);

export const truncateWords = (text: string, words: number): string => {
	const parts = text.split(/\s+/).filter(Boolean);
	return parts.length <= words
		? parts.join(" ")
		: `${parts.slice(0, words).join(" ")} …`;
};

export const articleText = (a: Article, words: number): string =>
	truncateWords(a.body ?? a.snippet ?? a.title, words);

export const toSource = (a: Article): Source => {
	const s: Source = {
		url: a.url,
		publisher: a.publisher,
		publishedAt: a.publishedAt,
		title: a.title,
		kind: a.kind,
		bodySource: a.bodySource,
	};
	if (a.language) s.language = a.language;
	return s;
};

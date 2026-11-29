import { join } from "node:path";
import { z } from "zod";
import { FmpCacheMissError } from "./errors";
import { readJson, writeJsonAtomic } from "./fs";
import { type FmpArticle, FmpArticleSchema, parseRows } from "./schemas";
import { CURRENT_TTL, type StoreContext } from "./store";

const ENDPOINT = "fmp-articles";

const IndexSchema = z.object({
	version: z.literal(1),
	headFetchedAt: z.string().optional(),
	complete: z.boolean().default(false),
	articles: z.record(
		z.object({
			date: z.string(),
			tickers: z.array(z.string()),
			title: z.string(),
		}),
	),
});
type ArticleIndex = z.infer<typeof IndexSchema>;

const ContentSchema = z.record(z.unknown());

export type FmpCrawlResult = {
	pagesFetched: number;
	articles: number;
	oldest?: string;
	newest?: string;
	complete: boolean;
};

export const articleTickers = (tickers: string): string[] =>
	tickers
		.split(",")
		.map((t) => t.trim().split(":").pop()?.trim().toUpperCase() ?? "")
		.filter((t) => t !== "");

const bounds = (idx: ArticleIndex): { oldest?: string; newest?: string } => {
	let oldest: string | undefined;
	let newest: string | undefined;
	for (const a of Object.values(idx.articles)) {
		const d = a.date.slice(0, 10);
		if (oldest === undefined || d < oldest) oldest = d;
		if (newest === undefined || d > newest) newest = d;
	}
	return { oldest, newest };
};

// The crawl walks a feed shared by all tickers, so it is capped per run to protect the daily call budget.
export const createArticles = (
	ctx: StoreContext,
	pageSize: number,
	maxPagesPerRun = Number.POSITIVE_INFINITY,
) => {
	let pagesThisRun = 0;
	const dir = join(ctx.cache.root, ENDPOINT);
	const indexPath = join(dir, "index.json");
	const shardPath = (month: string) => join(dir, "content", `${month}.json`);
	let lock: Promise<unknown> = Promise.resolve();

	const loadIndex = async (): Promise<ArticleIndex> => {
		const parsed = IndexSchema.safeParse(await readJson(indexPath));
		return parsed.success
			? parsed.data
			: { version: 1, complete: false, articles: {} };
	};

	const loadShard = async (month: string): Promise<Record<string, unknown>> => {
		const parsed = ContentSchema.safeParse(await readJson(shardPath(month)));
		return parsed.success ? parsed.data : {};
	};

	const storeContent = async (
		rows: unknown[],
		parsed: FmpArticle[],
	): Promise<void> => {
		const byMonth = new Map<string, [string, unknown][]>();
		parsed.forEach((a, i) => {
			const month = a.date.slice(0, 7);
			byMonth.set(month, [...(byMonth.get(month) ?? []), [a.link, rows[i]]]);
		});
		for (const [month, items] of byMonth) {
			const shard = await loadShard(month);
			for (const [link, row] of items) shard[link] = row;
			await writeJsonAtomic(shardPath(month), shard);
		}
	};

	const crawlLocked = async (
		until: string,
		refreshHead: boolean,
	): Promise<FmpCrawlResult> => {
		const idx = await loadIndex();
		const fetched = new Set<number>();

		const fetchPage = async (
			page: number,
		): Promise<{ rows: FmpArticle[]; added: number }> => {
			fetched.add(page);
			pagesThisRun++;
			const params = { page, limit: pageSize };
			const res = await ctx.http.get(ENDPOINT, params);
			const rows = parseRows(ENDPOINT, FmpArticleSchema, res.data);
			await writeJsonAtomic(join(dir, `page-${page}.json`), {
				fetchedAt: ctx.now().toISOString(),
				url: res.url,
				params,
				data: res.data,
			});
			await storeContent(res.data as unknown[], rows);
			let added = 0;
			for (const a of rows) {
				if (!idx.articles[a.link]) added++;
				idx.articles[a.link] = {
					date: a.date,
					tickers: articleTickers(a.tickers),
					title: a.title,
				};
			}
			await writeJsonAtomic(indexPath, idx);
			return { rows, added };
		};

		const oldestOf = (rows: FmpArticle[]) =>
			rows.reduce(
				(m, a) => (a.date.slice(0, 10) < m ? a.date.slice(0, 10) : m),
				"9999-12-31",
			);
		const newestOf = (rows: FmpArticle[]) =>
			rows.reduce(
				(m, a) => (a.date.slice(0, 10) > m ? a.date.slice(0, 10) : m),
				"0000-01-01",
			);

		const headStale =
			!idx.headFetchedAt ||
			ctx.now().getTime() - new Date(idx.headFetchedAt).getTime() >=
				CURRENT_TTL;
		if (!ctx.offline && refreshHead && headStale) {
			for (let page = 0; ; page++) {
				const { rows, added } = await fetchPage(page);
				if (rows.length === 0) {
					idx.complete = true;
					break;
				}
				if (added < rows.length || oldestOf(rows) < until) break;
				if (pagesThisRun >= maxPagesPerRun) break;
			}
			idx.headFetchedAt = ctx.now().toISOString();
			await writeJsonAtomic(indexPath, idx);
		}

		if (!ctx.offline) {
			// Pages shift as new articles arrive, so resume near the oldest known article and re-align by link.
			let page = Math.max(
				0,
				Math.floor((Object.keys(idx.articles).length - 1) / pageSize),
			);
			for (;;) {
				const { oldest } = bounds(idx);
				if (idx.complete || oldest === undefined || oldest < until) break;
				if (pagesThisRun >= maxPagesPerRun) break;
				while (fetched.has(page)) page++;
				const { rows, added } = await fetchPage(page);
				if (rows.length === 0) {
					idx.complete = true;
					await writeJsonAtomic(indexPath, idx);
					break;
				}
				const gap = added === rows.length && newestOf(rows) < oldest;
				page = gap && page > 0 && !fetched.has(page - 1) ? page - 1 : page + 1;
			}
		}

		return {
			pagesFetched: fetched.size,
			articles: Object.keys(idx.articles).length,
			...bounds(idx),
			complete: idx.complete,
		};
	};

	const serial = <T>(fn: () => Promise<T>): Promise<T> => {
		const run = lock.then(fn, fn);
		lock = run.catch(() => undefined);
		return run;
	};

	const crawl = (until: string, refreshHead = true): Promise<FmpCrawlResult> =>
		serial(() => crawlLocked(until, refreshHead));

	const forSymbol = async (
		symbol: string,
		from: string,
		to: string,
	): Promise<FmpArticle[]> => {
		const before = await loadIndex();
		const headDate = before.headFetchedAt?.slice(0, 10);
		const result = await crawl(from, headDate === undefined || to >= headDate);
		const covered =
			result.complete || (result.oldest !== undefined && result.oldest < from);
		if (ctx.offline && !covered)
			throw new FmpCacheMissError(ENDPOINT, `${from}_${to}`);
		const idx = await loadIndex();
		const wanted = symbol.toUpperCase();
		const links = Object.entries(idx.articles).filter(([, a]) => {
			const d = a.date.slice(0, 10);
			return d >= from && d <= to && a.tickers.includes(wanted);
		});
		const shards = new Map<string, Record<string, unknown>>();
		const rows: unknown[] = [];
		for (const [link, a] of links) {
			const month = a.date.slice(0, 7);
			if (!shards.has(month)) shards.set(month, await loadShard(month));
			const row = shards.get(month)?.[link];
			if (row !== undefined) rows.push(row);
		}
		return parseRows(ENDPOINT, FmpArticleSchema, rows).sort((a, b) =>
			a.date.localeCompare(b.date),
		);
	};

	return { crawl, forSymbol };
};

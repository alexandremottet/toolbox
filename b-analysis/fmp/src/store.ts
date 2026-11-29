import {
	type Cache,
	type CacheEntry,
	type Params,
	ageMs,
	paramsKey,
} from "./cache";
import { DAY, HOUR, isoDate, yearKey, yearOf, yearsBetween } from "./dates";
import { FmpCacheMissError, FmpPlanError } from "./errors";
import { FMP_BASE_URL, type FetchResult, type Http, publicUrl } from "./http";

export const STATIC_TTL = 7 * DAY;
export const PLAN_TTL = 7 * DAY;
export const CURRENT_TTL = 12 * HOUR;

export type StoreContext = {
	cache: Cache;
	http: Http;
	now: () => Date;
	offline: boolean;
};

type CachedSpec<T> = {
	endpoint: string;
	symbol?: string;
	params: Params;
	ttl: number;
	parse: (data: unknown) => T;
};

const planError = (
	entry: CacheEntry,
	endpoint: string,
	symbol: string | undefined,
	now: Date,
) =>
	entry.error && ageMs(entry, now) < PLAN_TTL
		? new FmpPlanError(endpoint, symbol, entry.error.message)
		: undefined;

const negativeEntry = (
	url: string,
	params: Params,
	now: Date,
	e: FmpPlanError,
): CacheEntry => ({
	fetchedAt: now.toISOString(),
	url,
	params,
	error: { status: 402, message: e.detail ?? "plan" },
});

export const cachedGet = async <T>(
	ctx: StoreContext,
	spec: CachedSpec<T>,
): Promise<T> => {
	const { endpoint, symbol, params } = spec;
	const { symbol: _omit, ...keyParams } = params;
	const ref = { endpoint, symbol, key: paramsKey(keyParams) };
	const now = ctx.now();
	const entry = await ctx.cache.read(ref);
	if (entry) {
		const refused = planError(entry, endpoint, symbol, now);
		if (refused) throw refused;
		if (!entry.error && (ctx.offline || ageMs(entry, now) < spec.ttl))
			return spec.parse(entry.data);
	}
	if (ctx.offline) throw new FmpCacheMissError(endpoint, ref.key);
	let result: FetchResult;
	try {
		result = await ctx.http.get(endpoint, params, symbol);
	} catch (e) {
		if (e instanceof FmpPlanError)
			await ctx.cache.write(
				ref,
				negativeEntry(
					publicUrl(FMP_BASE_URL, endpoint, params),
					params,
					ctx.now(),
					e,
				),
			);
		throw e;
	}
	const parsed = spec.parse(result.data);
	await ctx.cache.write(ref, {
		fetchedAt: ctx.now().toISOString(),
		url: result.url,
		params,
		data: result.data,
	});
	return parsed;
};

export type SpanFetch = (
	from: string,
	to: string,
) => Promise<{ url: string; params: Params; rows: unknown[] }>;

type RangedSpec<T> = {
	endpoint: string;
	symbol?: string;
	from: string;
	to: string;
	fetchSpan: SpanFetch;
	parse: (rows: unknown) => T[];
	dateOf: (row: T) => string;
};

// One network call covers every missing year; the response is then split into calendar-year chunks.
export const rangedGet = async <T>(
	ctx: StoreContext,
	spec: RangedSpec<T>,
): Promise<T[]> => {
	const { endpoint, symbol } = spec;
	const now = ctx.now();
	const today = isoDate(now);
	const to = spec.to < today ? spec.to : today;
	if (spec.from > to) return [];
	const years = yearsBetween(spec.from, to);
	const chunks = new Map<number, CacheEntry | undefined>();
	for (const y of years)
		chunks.set(y, await ctx.cache.read({ endpoint, symbol, key: yearKey(y) }));

	const usable = (y: number): boolean => {
		const e = chunks.get(y);
		if (!e || e.error) return false;
		return (
			ctx.offline || yearOf(e.fetchedAt) > y || ageMs(e, now) < CURRENT_TTL
		);
	};
	const missing = years.filter((y) => !usable(y));

	const first = missing[0];
	const last = missing[missing.length - 1];
	if (first !== undefined && last !== undefined) {
		if (ctx.offline) throw new FmpCacheMissError(endpoint, yearKey(first));
		const planRef = { endpoint, symbol, key: "_plan" };
		const plan = await ctx.cache.read(planRef);
		const refused = plan && planError(plan, endpoint, symbol, now);
		if (refused) throw refused;

		const spanTo = `${last}-12-31` < today ? `${last}-12-31` : today;
		let fetched: Awaited<ReturnType<SpanFetch>>;
		try {
			fetched = await spec.fetchSpan(`${first}-01-01`, spanTo);
		} catch (e) {
			if (e instanceof FmpPlanError) {
				await ctx.cache.write(
					planRef,
					negativeEntry(`${FMP_BASE_URL}/${endpoint}`, {}, ctx.now(), e),
				);
			}
			throw e;
		}
		const parsed = spec.parse(fetched.rows);
		const byYear = new Map<number, unknown[]>();
		parsed.forEach((row, i) => {
			const y = yearOf(spec.dateOf(row));
			byYear.set(y, [...(byYear.get(y) ?? []), fetched.rows[i]]);
		});
		const fetchedAt = ctx.now().toISOString();
		for (let y = first; y <= last; y++) {
			const yearTo = `${y}-12-31` < today ? `${y}-12-31` : today;
			const entry: CacheEntry = {
				fetchedAt,
				url: fetched.url,
				params: {
					...(symbol ? { symbol } : {}),
					from: `${y}-01-01`,
					to: yearTo,
				},
				data: byYear.get(y) ?? [],
			};
			await ctx.cache.write({ endpoint, symbol, key: yearKey(y) }, entry);
			chunks.set(y, entry);
		}
	}

	return years.flatMap((y) =>
		spec.parse(chunks.get(y)?.data ?? []).filter((row) => {
			const d = spec.dateOf(row).slice(0, 10);
			return d >= spec.from && d <= to;
		}),
	);
};

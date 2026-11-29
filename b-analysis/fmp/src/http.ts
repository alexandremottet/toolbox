import pLimit from "p-limit";
import type { Budget } from "./budget";
import type { Params } from "./cache";
import {
	FmpAuthError,
	FmpHttpError,
	FmpPlanError,
	FmpSchemaError,
} from "./errors";

export const FMP_BASE_URL = "https://financialmodelingprep.com/stable";

export type HttpOptions = {
	apiKey?: string;
	maxPerMinute: number;
	fetch: typeof fetch;
	sleep: (ms: number) => Promise<void>;
	budget: Budget;
	baseUrl?: string;
};

export type FetchResult = { url: string; data: unknown };

const MAX_TRIES = 3;
const PLAN_PREFIXES = ["Restricted Endpoint", "Premium Query Parameter"];

export const publicUrl = (
	base: string,
	endpoint: string,
	params: Params,
): string => {
	const qs = new URLSearchParams(
		Object.entries(params).map(([k, v]): [string, string] => [k, String(v)]),
	).toString();
	return `${base}/${endpoint}${qs ? `?${qs}` : ""}`;
};

const createTokenBucket = (
	perMinute: number,
	sleep: (ms: number) => Promise<void>,
) => {
	let tokens = perMinute;
	let last = Date.now();
	return async (): Promise<void> => {
		for (;;) {
			const t = Date.now();
			tokens = Math.min(perMinute, tokens + ((t - last) * perMinute) / 60_000);
			last = t;
			if (tokens >= 1) {
				tokens -= 1;
				return;
			}
			await sleep(Math.ceil(((1 - tokens) * 60_000) / perMinute));
		}
	};
};

const isRetryable = (status: number): boolean =>
	status === 429 || status >= 500;

export const createHttp = (opts: HttpOptions) => {
	const base = opts.baseUrl ?? FMP_BASE_URL;
	const limit = pLimit(4);
	const take = createTokenBucket(opts.maxPerMinute, opts.sleep);

	const attempt = async (
		endpoint: string,
		params: Params,
	): Promise<Response> => {
		await opts.budget.spend(endpoint);
		await take();
		const url = new URL(publicUrl(base, endpoint, params));
		url.searchParams.set("apikey", opts.apiKey ?? "");
		return opts.fetch(url, { signal: AbortSignal.timeout(30_000) });
	};

	const get = (
		endpoint: string,
		params: Params,
		symbol?: string,
	): Promise<FetchResult> =>
		limit(async () => {
			if (!opts.apiKey) throw new FmpAuthError(endpoint);
			const url = publicUrl(base, endpoint, params);
			for (let tryNo = 1; ; tryNo++) {
				let res: Response;
				try {
					res = await attempt(endpoint, params);
				} catch (e) {
					if (e instanceof Error && e.name.startsWith("Fmp")) throw e;
					if (tryNo < MAX_TRIES) {
						await opts.sleep(500 * 2 ** (tryNo - 1));
						continue;
					}
					throw new FmpHttpError(endpoint, 0, "network error");
				}
				const body = await res.text();
				const trimmed = body.trimStart();
				if (
					res.status === 402 ||
					PLAN_PREFIXES.some((p) => trimmed.startsWith(p))
				) {
					throw new FmpPlanError(endpoint, symbol, trimmed.split(":")[0]);
				}
				if (res.status === 401 || res.status === 403)
					throw new FmpAuthError(endpoint, res.status);
				if (isRetryable(res.status) && tryNo < MAX_TRIES) {
					await opts.sleep(500 * 2 ** (tryNo - 1));
					continue;
				}
				if (!res.ok) throw new FmpHttpError(endpoint, res.status, body);
				let data: unknown;
				try {
					data = JSON.parse(body);
				} catch {
					throw new FmpSchemaError(endpoint, "response is not JSON");
				}
				if (
					data &&
					typeof data === "object" &&
					!Array.isArray(data) &&
					"Error Message" in data
				) {
					const message = String(data["Error Message"]);
					if (/api ?key/i.test(message))
						throw new FmpAuthError(endpoint, res.status);
					throw new FmpHttpError(endpoint, res.status, message);
				}
				return { url, data };
			}
		});

	return { get };
};
export type Http = ReturnType<typeof createHttp>;

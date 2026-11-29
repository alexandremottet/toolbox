import type { Clock } from "./gate";

export const PUBLISHER_UA = "b-analysis/0.1 (+personal research)";

export type Net = Clock & {
	fetch: typeof fetch;
	offline: boolean;
	cacheDir: string;
};

export type NetOptions = {
	cacheDir: string;
	offline?: boolean;
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	now?: () => Date;
};

export const REQUEST_TIMEOUT_MS = 30_000;

// Without a deadline one silent host can stall a whole run.
export const withTimeout =
	(f: typeof fetch, ms = REQUEST_TIMEOUT_MS): typeof fetch =>
	(input, init) => {
		const signals = [
			AbortSignal.timeout(ms),
			...(init?.signal ? [init.signal] : []),
		];
		return f(input, { ...init, signal: AbortSignal.any(signals) });
	};

export const createNet = (o: NetOptions): Net => ({
	cacheDir: o.cacheDir.replace(/\/$/, ""),
	offline: o.offline ?? false,
	fetch: withTimeout(o.fetch ?? globalThis.fetch),
	sleep: o.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))),
	now: o.now ?? (() => new Date()),
});

export class HttpStatusError extends Error {
	constructor(
		readonly url: string,
		readonly status: number,
		body: string,
	) {
		super(
			`HTTP ${status} for ${url}${body ? `: ${body.slice(0, 160).trim()}` : ""}`,
		);
		this.name = "HttpStatusError";
	}
}

export const errorMessage = (e: unknown): string =>
	e instanceof Error ? e.message : String(e);

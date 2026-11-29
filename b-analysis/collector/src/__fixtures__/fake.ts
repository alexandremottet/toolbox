import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Stock } from "@toolbox/b-analysis-core";

export const fixture = (name: string): string =>
	readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

export const fixtureJson = (name: string): unknown => JSON.parse(fixture(name));

export type Reply = { status?: number; body: unknown; contentType?: string };
export type Call = { url: URL; headers: Headers };
export type Route = (url: URL) => Reply | undefined;

export const fakeFetch = (route: Route) => {
	const calls: Call[] = [];
	const fn = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : input);
		calls.push({ url, headers: new Headers(init?.headers) });
		const reply = route(url) ?? { status: 404, body: "not found" };
		const body =
			typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
		return new Response(body, {
			status: reply.status ?? 200,
			headers: { "content-type": reply.contentType ?? "text/html" },
		});
	}) as typeof fetch;
	return { fetch: fn, calls };
};

export const tempDir = (): Promise<string> =>
	mkdtemp(join(tmpdir(), "bana-collector-"));

export const fakeClock = (iso: string) => {
	let t = new Date(iso).getTime();
	const sleeps: number[] = [];
	return {
		now: () => new Date(t),
		sleep: async (ms: number) => {
			sleeps.push(ms);
			t += ms;
		},
		sleeps,
	};
};

export const NVDA: Stock = {
	ticker: "NVDA",
	fmpSymbol: "NVDA",
	name: "NVIDIA Corporation",
	exchange: "NASDAQ",
	currency: "USD",
	timezone: "America/New_York",
	benchmark: "SPY",
	groups: [],
};

export const ASML: Stock = {
	...NVDA,
	ticker: "ASML",
	fmpSymbol: "ASML",
	name: "ASML Holding N.V.",
};

export const SEC_UA = "b-analysis test@example.com";

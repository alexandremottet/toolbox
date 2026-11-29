import { readFileSync } from "node:fs";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_KEY = "sk-test-secret-key-123";

export const fixture = (name: string): string =>
	readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

export const fixtureJson = (name: string): unknown => JSON.parse(fixture(name));

export type Reply = { status?: number; body: unknown };
export type Route = (url: URL) => Reply | undefined;

export const fakeFetch = (route: Route) => {
	const calls: URL[] = [];
	const fn = (async (input: string | URL | Request) => {
		const url = new URL(input instanceof Request ? input.url : input);
		calls.push(url);
		const reply = route(url) ?? { status: 404, body: "[]" };
		const body =
			typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
		return new Response(body, { status: reply.status ?? 200 });
	}) as typeof fetch;
	return { fetch: fn, calls };
};

export const endpointOf = (url: URL): string =>
	url.pathname.replace(/^\/stable\//, "");

export const tempDir = (): Promise<string> =>
	mkdtemp(join(tmpdir(), "bana-fmp-"));

export const listFiles = async (dir: string): Promise<string[]> => {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	return entries
		.filter((e) => e.isFile())
		.map((e) => join(e.parentPath, e.name));
};

export const readAll = async (dir: string): Promise<string> => {
	const files = await listFiles(dir);
	return (await Promise.all(files.map((f) => readFile(f, "utf8")))).join("\n");
};

export const clock = (iso: string) => {
	let t = new Date(iso).getTime();
	return {
		now: () => new Date(t),
		advance: (ms: number) => {
			t += ms;
		},
	};
};

export const noSleep = async (): Promise<void> => {};

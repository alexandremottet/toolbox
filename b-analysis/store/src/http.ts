import { createReaderInternals } from "./reader";
import type { DictionaryReader } from "./types";

export type { DateRange, DictionaryReader } from "./types";
export { DictionaryFileError } from "./errors";

export const createHttpReader = (
	baseUrl: string,
	fetchFn?: typeof fetch,
): DictionaryReader => {
	const base = baseUrl.replace(/\/+$/, "");
	const doFetch = fetchFn ?? ((input, init) => globalThis.fetch(input, init));
	return createReaderInternals({
		read: async (path) => {
			const url = `${base}/${path}`;
			const res = await doFetch(url);
			if (res.status === 404) return undefined;
			if (!res.ok) throw new Error(`GET ${url} failed with HTTP ${res.status}`);
			return res.text();
		},
	}).reader;
};

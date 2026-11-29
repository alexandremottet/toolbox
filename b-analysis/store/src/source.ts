import type { z } from "zod";
import { DictionaryFileError } from "./errors";

export interface Source {
	read(path: string): Promise<string | undefined>;
	listDirs?(path: string): Promise<string[]>;
}

export const loadJson = async <S extends z.ZodTypeAny>(
	source: Source,
	path: string,
	schema: S,
): Promise<z.output<S> | undefined> => {
	const text = await source.read(path);
	if (text === undefined) return undefined;
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch (error) {
		throw new DictionaryFileError(
			path,
			error instanceof Error ? error.message : String(error),
		);
	}
	const parsed = schema.safeParse(raw);
	if (!parsed.success)
		throw new DictionaryFileError(path, parsed.error.message);
	return parsed.data;
};

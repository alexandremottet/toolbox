import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

export type FileInfo = { path: string; rel: string; size: number };

export const listFiles = async (root: string): Promise<FileInfo[]> => {
	const entries = await readdir(root, {
		recursive: true,
		withFileTypes: true,
	}).catch(() => []);
	const files = entries
		.filter((e) => e.isFile())
		.map((e) => join(e.parentPath, e.name));
	return Promise.all(
		files.map(async (path) => ({
			path,
			rel: relative(root, path).split(sep).join("/"),
			size: (await stat(path)).size,
		})),
	);
};

export const readJsonFile = async (path: string): Promise<unknown> => {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return undefined;
	}
};

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

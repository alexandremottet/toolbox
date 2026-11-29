import { randomUUID } from "node:crypto";
import {
	mkdir,
	readFile,
	readdir,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Source } from "./source";

const isMissing = (error: unknown): boolean =>
	error instanceof Error && "code" in error && error.code === "ENOENT";

export interface FsSource extends Source {
	write(path: string, text: string): Promise<void>;
	remove(path: string): Promise<void>;
}

export const createFsSource = (root: string): FsSource => {
	const read = async (path: string) => {
		try {
			return await readFile(join(root, path), "utf8");
		} catch (error) {
			if (isMissing(error)) return undefined;
			throw error;
		}
	};
	return {
		read,
		listDirs: async (path) => {
			try {
				const entries = await readdir(join(root, path), {
					withFileTypes: true,
				});
				return entries.filter((e) => e.isDirectory()).map((e) => e.name);
			} catch (error) {
				if (isMissing(error)) return [];
				throw error;
			}
		},
		write: async (path, text) => {
			if ((await read(path)) === text) return;
			const target = join(root, path);
			await mkdir(dirname(target), { recursive: true });
			const tmp = `${target}.${randomUUID()}.tmp`;
			try {
				await writeFile(tmp, text, "utf8");
				await rename(tmp, target);
			} catch (error) {
				await rm(tmp, { force: true });
				throw error;
			}
		},
		remove: (path) => rm(join(root, path), { force: true }),
	};
};

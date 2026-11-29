import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

export const tempDir = (prefix: string) =>
	mkdtemp(join(tmpdir(), `bana-analyzer-${prefix}-`));

/** Every file under `root`, keyed by relative path. */
export const readTree = async (
	root: string,
): Promise<Record<string, string>> => {
	const out: Record<string, string> = {};
	const walk = async (dir: string) => {
		for (const e of await readdir(dir, { withFileTypes: true })) {
			const p = join(dir, e.name);
			if (e.isDirectory()) await walk(p);
			else out[relative(root, p)] = await readFile(p, "utf8");
		}
	};
	await walk(root);
	return Object.fromEntries(
		Object.entries(out).sort(([a], [b]) => a.localeCompare(b)),
	);
};

import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import type { Connect, Plugin } from "vite";

const hasStocks = (root: string): boolean => {
	try {
		const index = JSON.parse(
			readFileSync(join(root, "index.json"), "utf8"),
		) as { stocks?: unknown[] };
		return (index.stocks?.length ?? 0) > 0;
	} catch {
		return false;
	}
};

// DICTIONARY_PATH wins when set. Otherwise ../data/dictionary, or the test fixture while that one is still empty.
export const resolveDictionary = (
	appDir: string,
	env = process.env,
): { root: string; why: string } => {
	const explicit =
		env.DICTIONARY_PATH ??
		(env.DATA_PATH ? join(env.DATA_PATH, "dictionary") : undefined);
	if (explicit)
		return { root: resolve(appDir, explicit), why: "DICTIONARY_PATH" };
	const data = resolve(appDir, "../data/dictionary");
	if (hasStocks(data)) return { root: data, why: "default" };
	return {
		root: resolve(appDir, "fixtures/dictionary"),
		why: "fixture (data/dictionary has no stocks yet)",
	};
};

const serve =
	(root: string): Connect.NextHandleFunction =>
	(req: IncomingMessage, res: ServerResponse, next) => {
		if (req.method !== "GET" && req.method !== "HEAD") return next();
		const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
		const file = normalize(join(root, path));
		const rel = relative(root, file);
		if (
			rel.startsWith("..") ||
			isAbsolute(rel) ||
			rel.split(sep).includes("..")
		) {
			res.statusCode = 403;
			return res.end();
		}
		if (!existsSync(file) || !statSync(file).isFile()) {
			res.statusCode = 404;
			return res.end("Not found");
		}
		res.setHeader(
			"Content-Type",
			file.endsWith(".json") ? "application/json" : "application/octet-stream",
		);
		res.setHeader("Cache-Control", "no-cache");
		if (req.method === "HEAD") return res.end();
		createReadStream(file).pipe(res);
	};

export const dictionaryPlugin = (appDir: string, mount = "/data"): Plugin => {
	const { root, why } = resolveDictionary(appDir);
	const announce = (log: (msg: string) => void) =>
		log(`  dictionary: ${root} (${why}) at ${mount}`);
	return {
		name: "bana-dictionary",
		configureServer(server) {
			announce((m) => server.config.logger.info(m));
			server.middlewares.use(mount, serve(root));
		},
		configurePreviewServer(server) {
			announce((m) => server.config.logger.info(m));
			server.middlewares.use(mount, serve(root));
		},
	};
};

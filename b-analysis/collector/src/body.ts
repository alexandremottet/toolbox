import { Readability } from "@mozilla/readability";
import { sha1 } from "@toolbox/b-analysis-core";
import { parseHTML } from "linkedom";
import { z } from "zod";
import { readJson, writeJson } from "./cache";
import { type Gate, createHostGates } from "./gate";
import { type Net, PUBLISHER_UA, createNet, errorMessage } from "./net";
import { loadRobots, robotsAllow } from "./robots";
import { collapse } from "./text";
import type { BodyStatus } from "./types";

const MIN_TEXT_CHARS = 500;
const PAYWALL_MARKERS = [
	"subscribe to continue",
	"to continue reading",
	"already a subscriber",
	"subscribers only",
	"for subscribers",
	"sign in to read",
	"create a free account to continue",
	"this article is reserved",
	"unlock this article",
];

const EntrySchema = z.object({
	url: z.string(),
	fetchedAt: z.string(),
	status: z.enum(["ok", "paywall", "blocked", "error", "skipped"]),
	text: z.string().optional(),
	error: z.string().optional(),
});
type Entry = z.infer<typeof EntrySchema>;

export type BodyResult = {
	status: BodyStatus;
	text?: string;
	error?: string;
	fromCache: boolean;
};

export type BodyFetcher = (url: string) => Promise<BodyResult>;

const FINAL: BodyStatus[] = ["ok", "paywall", "blocked"];

export const extractReadable = (html: string, url?: string): string => {
	const { document } = parseHTML(html);
	if (url) {
		const base = document.createElement("base");
		base.setAttribute("href", url);
		document.head?.appendChild(base);
	}
	const parsed = new Readability(document as never).parse();
	return collapse(parsed?.textContent ?? "");
};

const classify = (text: string): BodyStatus => {
	const lower = text.toLowerCase();
	if (
		text.length < MIN_TEXT_CHARS ||
		PAYWALL_MARKERS.some((m) => lower.includes(m))
	)
		return "paywall";
	return "ok";
};

export const createBodyFetcher = (net: Net): BodyFetcher => {
	const gates = createHostGates(2, 1000, net);
	const robotsGate = (host: string): Gate => gates(host);
	const entryPath = (url: string) =>
		`${net.cacheDir}/articles/${sha1(url)}.json`;

	return async (url) => {
		const path = entryPath(url);
		const prior = EntrySchema.safeParse(await readJson(path));
		if (prior.success && (net.offline || FINAL.includes(prior.data.status))) {
			return {
				status: prior.data.status,
				text: prior.data.text,
				fromCache: true,
			};
		}
		if (net.offline)
			return { status: "skipped", error: "offline", fromCache: true };
		let target: URL;
		try {
			target = new URL(url);
		} catch {
			return { status: "error", error: `bad url ${url}`, fromCache: false };
		}
		const gate = robotsGate(target.host);
		try {
			const robots = await loadRobots(net, target, gate);
			if (!robotsAllow(robots, target))
				return { status: "blocked", error: "robots.txt", fromCache: false };
		} catch (e) {
			return {
				status: "error",
				error: `robots.txt: ${errorMessage(e)}`,
				fromCache: false,
			};
		}
		let entry: Entry;
		try {
			const res = await gate(() =>
				net.fetch(target, {
					headers: {
						"User-Agent": PUBLISHER_UA,
						Accept: "text/html,application/xhtml+xml",
					},
					redirect: "follow",
				}),
			);
			const fetchedAt = net.now().toISOString();
			if (res.status === 401 || res.status === 403 || res.status === 451) {
				entry = {
					url,
					fetchedAt,
					status: "blocked",
					error: `HTTP ${res.status}`,
				};
			} else if (res.status === 402) {
				entry = { url, fetchedAt, status: "paywall", error: "HTTP 402" };
			} else if (!res.ok) {
				entry = {
					url,
					fetchedAt,
					status: "error",
					error: `HTTP ${res.status}`,
				};
			} else {
				const text = extractReadable(await res.text(), res.url || url);
				entry = {
					url,
					fetchedAt,
					status: classify(text),
					text: text || undefined,
				};
			}
		} catch (e) {
			entry = {
				url,
				fetchedAt: net.now().toISOString(),
				status: "error",
				error: errorMessage(e),
			};
		}
		await writeJson(path, entry);
		return {
			status: entry.status,
			text: entry.text,
			error: entry.error,
			fromCache: false,
		};
	};
};

export type FetchArticleBodyOptions = {
	cacheDir: string;
	offline?: boolean;
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	now?: () => Date;
};

export const fetchArticleBody = (
	url: string,
	opts: FetchArticleBodyOptions,
): Promise<BodyResult> => createBodyFetcher(createNet(opts))(url);

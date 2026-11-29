import type { SourceId } from "./types";

export type Dedupable = {
	url: string;
	title: string;
	publisher: string;
	publishedAt: string;
	kind: SourceId;
};

export type DedupeGroup<T> = { main: T; duplicates: T[] };

const WINDOW_MS = 48 * 3_600_000;
const THRESHOLD = 0.8;

const REPUTABLE = [
	"reuters",
	"bloomberg",
	"wsj",
	"wall street journal",
	"ft.com",
	"financial times",
	"apnews",
	"associated press",
	"cnbc",
	"nytimes",
	"barrons",
	"marketwatch",
	"economist",
];

const KIND_RANK: Record<SourceId, number> = {
	sec_filing: 5,
	fmp_press: 4,
	fmp_news: 2,
	fmp_article: 2,
	gdelt: 1,
};

export const reputation = (
	a: Pick<Dedupable, "publisher" | "url" | "kind">,
): number => {
	const hay = `${a.publisher} ${a.url}`.toLowerCase();
	return KIND_RANK[a.kind] + (REPUTABLE.some((r) => hay.includes(r)) ? 3 : 0);
};

const SUFFIX_SPLIT = /\s+[-|–—]\s+/;

export const normalizeTitle = (title: string): string => {
	let t = title.trim().replace(/\s*\((reuters|ap|bloomberg|afp)\)\s*$/i, "");
	const parts = t.split(SUFFIX_SPLIT);
	const last = parts[parts.length - 1];
	if (parts.length > 1 && last && last.split(/\s+/).length <= 4)
		t = parts.slice(0, -1).join(" ");
	return t
		.toLowerCase()
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/[’']s\b/g, "")
		.replace(/[^\p{L}\p{N}\s]/gu, " ")
		.replace(/\s+/g, " ")
		.trim();
};

export const titleTokens = (title: string): Set<string> =>
	new Set(
		normalizeTitle(title)
			.split(" ")
			.filter((w) => w !== ""),
	);

export const jaccard = (a: Set<string>, b: Set<string>): number => {
	if (a.size === 0 && b.size === 0) return 1;
	let inter = 0;
	for (const t of a) if (b.has(t)) inter++;
	return inter / (a.size + b.size - inter);
};

const canonicalUrl = (url: string): string => {
	try {
		const u = new URL(url);
		return `${u.host.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`.toLowerCase();
	} catch {
		return url;
	}
};

const better = <T extends Dedupable>(a: T, b: T): T => {
	const ra = reputation(a);
	const rb = reputation(b);
	if (ra !== rb) return ra > rb ? a : b;
	return a.publishedAt <= b.publishedAt ? a : b;
};

export const dedupe = <T extends Dedupable>(items: T[]): DedupeGroup<T>[] => {
	const sorted = [...items].sort((a, b) =>
		a.publishedAt.localeCompare(b.publishedAt),
	);
	type G = {
		members: T[];
		tokens: Set<string>[];
		urls: Set<string>;
		first: number;
		kind: SourceId;
	};
	const groups: G[] = [];
	for (const item of sorted) {
		const t = new Date(item.publishedAt).getTime();
		const tokens = titleTokens(item.title);
		const url = canonicalUrl(item.url);
		const group = groups.find(
			(g) =>
				g.urls.has(url) ||
				(item.kind !== "sec_filing" &&
					g.kind !== "sec_filing" &&
					Math.abs(t - g.first) <= WINDOW_MS &&
					g.tokens.some((gt) => jaccard(gt, tokens) >= THRESHOLD)),
		);
		if (group) {
			group.members.push(item);
			group.tokens.push(tokens);
			group.urls.add(url);
		} else {
			groups.push({
				members: [item],
				tokens: [tokens],
				urls: new Set([url]),
				first: t,
				kind: item.kind,
			});
		}
	}
	return groups.map((g) => {
		const main = g.members.reduce(better);
		return { main, duplicates: g.members.filter((m) => m !== main) };
	});
};

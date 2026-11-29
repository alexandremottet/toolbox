import { type EventCategory, sha1 } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { HOUR, cached } from "../cache";
import { inWindows, localDate } from "../dates";
import { type Net, errorMessage } from "../net";
import { capWords, htmlToText, wordCount } from "../text";
import type { DateWindow, NewsSource, RawArticle, StockRef } from "../types";
import { resolveCik } from "./cik";
import {
	ARCHIVES_BASE,
	SUBMISSIONS_BASE,
	type SecHttp,
	createSecHttp,
} from "./sec-http";

const FORMS = new Set(["8-K", "6-K"]);
const MAX_WORDS = 3000;
const MIN_PRIMARY_WORDS = 300;
const SUBMISSIONS_TTL = 12 * HOUR;
const FOREVER = Number.POSITIVE_INFINITY;

const arr = <T extends z.ZodTypeAny>(t: T) => z.array(t);
const FilingArraysSchema = z.object({
	accessionNumber: arr(z.string()),
	filingDate: arr(z.string()),
	acceptanceDateTime: arr(z.string()),
	form: arr(z.string()),
	primaryDocument: arr(z.string()),
	items: arr(z.string().nullable()).optional(),
});
type FilingArrays = z.infer<typeof FilingArraysSchema>;

const SubmissionsSchema = z.object({
	cik: z.union([z.string(), z.number()]),
	name: z.string(),
	filings: z.object({
		recent: FilingArraysSchema,
		files: z
			.array(
				z.object({
					name: z.string(),
					filingFrom: z.string(),
					filingTo: z.string(),
				}),
			)
			.default([]),
	}),
});

const IndexSchema = z.object({
	directory: z.object({
		item: z.array(z.object({ name: z.string() }).passthrough()),
	}),
});

export const SEC_ITEMS: Record<string, string> = {
	"1.01": "Material Definitive Agreement",
	"1.02": "Termination of a Material Definitive Agreement",
	"1.03": "Bankruptcy or Receivership",
	"2.01": "Completion of Acquisition or Disposition of Assets",
	"2.02": "Results of Operations and Financial Condition",
	"2.03": "Creation of a Direct Financial Obligation",
	"2.05": "Costs Associated with Exit or Disposal Activities",
	"2.06": "Material Impairments",
	"3.01": "Notice of Delisting",
	"4.02": "Non-Reliance on Previously Issued Financial Statements",
	"5.02": "Departure or Appointment of Directors or Officers",
	"5.03": "Amendments to Articles or Bylaws",
	"5.07": "Submission of Matters to a Vote of Security Holders",
	"7.01": "Regulation FD Disclosure",
	"8.01": "Other Events",
	"9.01": "Financial Statements and Exhibits",
};

const ITEM_CATEGORY: [string, EventCategory][] = [
	["2.02", "earnings"],
	["1.01", "m_and_a"],
	["2.01", "m_and_a"],
	["4.02", "scandal_governance"],
	["5.02", "scandal_governance"],
	["1.03", "legal_regulatory"],
	["3.01", "legal_regulatory"],
	["7.01", "guidance"],
	["8.01", "other_catalyst"],
];

export const secItemCategory = (items: string[]): EventCategory | undefined =>
	ITEM_CATEGORY.find(([code]) => items.includes(code))?.[1];

export type SecFiling = {
	cik: string;
	company: string;
	form: string;
	filingDate: string;
	acceptedAt: string;
	accession: string;
	primaryDocument: string;
	items: string[];
};

export const filingFolder = (f: Pick<SecFiling, "cik" | "accession">): string =>
	`${ARCHIVES_BASE}/${Number(f.cik)}/${f.accession.replace(/-/g, "")}`;

export const filingUrl = (f: SecFiling): string =>
	`${filingFolder(f)}/${f.primaryDocument}`;

const toIso = (s: string): string =>
	/[zZ]|[+-]\d{2}:\d{2}$/.test(s) ? s : `${s}Z`;

const rows = (a: FilingArrays, cik: string, company: string): SecFiling[] =>
	a.form.map((form, i) => ({
		cik,
		company,
		form,
		filingDate: a.filingDate[i] ?? "",
		acceptedAt: toIso(
			a.acceptanceDateTime[i] ?? `${a.filingDate[i]}T00:00:00Z`,
		),
		accession: a.accessionNumber[i] ?? "",
		primaryDocument: a.primaryDocument[i] ?? "",
		items: (a.items?.[i] ?? "")
			.split(",")
			.map((s) => s.trim())
			.filter((s) => s !== ""),
	}));

export const filingTitle = (f: SecFiling): string => {
	const labels = f.items
		.filter((i) => i !== "9.01")
		.map((i) => SEC_ITEMS[i] ?? `Item ${i}`);
	return `${f.company} ${f.form}${labels.length ? `: ${labels.join("; ")}` : ""}`;
};

export type SecSourceOptions = {
	net: Net;
	userAgent?: string;
	windows?: DateWindow[];
	warn?: (message: string) => void;
};

export const createSecSource = (opts: SecSourceOptions): NewsSource => {
	const { net } = opts;
	const warn = opts.warn ?? (() => {});
	const sec: SecHttp | undefined = opts.userAgent
		? createSecHttp(net, opts.userAgent)
		: undefined;
	const ciks = new Map<string, string | undefined>();

	const cikOf = async (stock: StockRef, http: SecHttp) => {
		if (!ciks.has(stock.ticker))
			ciks.set(stock.ticker, await resolveCik(stock, net, http));
		return ciks.get(stock.ticker);
	};

	const submissions = (http: SecHttp, cik: string) =>
		cached({
			path: `${net.cacheDir}/sec/submissions/CIK${cik}.json`,
			ttlMs: SUBMISSIONS_TTL,
			schema: SubmissionsSchema,
			now: net.now,
			offline: net.offline,
			load: async () =>
				SubmissionsSchema.parse(
					await http.json(`${SUBMISSIONS_BASE}/CIK${cik}.json`),
				),
		});

	const olderFile = (http: SecHttp, name: string) =>
		cached({
			path: `${net.cacheDir}/sec/submissions/${name}`,
			ttlMs: FOREVER,
			schema: FilingArraysSchema,
			now: net.now,
			offline: net.offline,
			load: async () =>
				FilingArraysSchema.parse(
					await http.json(`${SUBMISSIONS_BASE}/${name}`),
				),
		});

	const docText = (http: SecHttp, url: string) =>
		cached({
			path: `${net.cacheDir}/sec/docs/${sha1(url)}.json`,
			ttlMs: FOREVER,
			schema: z.string(),
			now: net.now,
			offline: net.offline,
			load: async () => htmlToText(await http.text(url)),
		});

	const filingText = async (http: SecHttp, f: SecFiling): Promise<string> => {
		const primary = await docText(http, filingUrl(f));
		if (wordCount(primary) >= MIN_PRIMARY_WORDS)
			return capWords(primary, MAX_WORDS);
		// Foreign issuers (6-K) usually put the press release in an EX-99 exhibit.
		const index = await cached({
			path: `${net.cacheDir}/sec/index/${f.accession}.json`,
			ttlMs: FOREVER,
			schema: IndexSchema,
			now: net.now,
			offline: net.offline,
			load: async () =>
				IndexSchema.parse(await http.json(`${filingFolder(f)}/index.json`)),
		});
		const exhibit = index.directory.item.find(
			(i) => /ex-?99/i.test(i.name) && /\.html?$/i.test(i.name),
		);
		if (!exhibit) return capWords(primary, MAX_WORDS);
		const ex = await docText(http, `${filingFolder(f)}/${exhibit.name}`);
		return capWords(
			wordCount(ex) > wordCount(primary) ? ex : primary,
			MAX_WORDS,
		);
	};

	const source: NewsSource = {
		id: "sec_filing",
		async available(stock) {
			if (!sec) {
				source.unavailableReason =
					"SEC_USER_AGENT is not set, SEC filings are skipped";
				return false;
			}
			const cik = await cikOf(stock, sec);
			if (!cik)
				source.unavailableReason = `no SEC CIK found for ${stock.ticker}`;
			return cik !== undefined;
		},
		async list(stock, from, to) {
			if (!sec) return [];
			const cik = await cikOf(stock, sec);
			if (!cik) return [];
			const sub = await submissions(sec, cik);
			const company = sub.name;
			const all = rows(sub.filings.recent, cik, company);
			const oldestRecent = all.reduce(
				(m, f) => (f.filingDate < m ? f.filingDate : m),
				"9999-12-31",
			);
			if (from < oldestRecent) {
				for (const file of sub.filings.files) {
					if (file.filingTo < from || file.filingFrom > to) continue;
					all.push(...rows(await olderFile(sec, file.name), cik, company));
				}
			}
			const filings = all.filter(
				(f) => FORMS.has(f.form) && f.filingDate >= from && f.filingDate <= to,
			);
			const unique = [
				...new Map(filings.map((f) => [f.accession, f])).values(),
			];
			const windows = opts.windows;
			return Promise.all(
				unique.map(async (f): Promise<RawArticle> => {
					const article: RawArticle = {
						url: filingUrl(f),
						title: filingTitle(f),
						publisher: "SEC EDGAR",
						publishedAt: f.acceptedAt,
						snippet: filingTitle(f),
						kind: "sec_filing",
						language: "en",
						form: f.form,
						items: f.items,
						categoryHint: secItemCategory(f.items),
					};
					if (
						!windows ||
						!inWindows(localDate(f.acceptedAt, stock.timezone), windows)
					)
						return article;
					try {
						return { ...article, text: await filingText(sec, f) };
					} catch (e) {
						warn(
							`sec_filing: could not read ${article.url}: ${errorMessage(e)}`,
						);
						return article;
					}
				}),
			).then((list) =>
				list.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)),
			);
		},
	};
	return source;
};

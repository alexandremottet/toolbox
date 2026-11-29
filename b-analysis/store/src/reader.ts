import {
	DictionaryIndexSchema,
	GroupSchema,
	MethodsSummarySchema,
	PricesFileSchema,
	RunLogSchema,
	SignalsFileSchema,
	TrendSchema,
	YearFileSchema,
} from "@toolbox/b-analysis-core";
import type {
	DictionaryIndex,
	Event,
	Prediction,
	YearFile,
} from "@toolbox/b-analysis-core";
import { z } from "zod";
import { sortEvents, sortPredictions } from "./canonical";
import { YearsManifestSchema, paths } from "./layout";
import type { Source } from "./source";
import { loadJson } from "./source";
import type { DateRange, DictionaryReader } from "./types";

export const emptyIndex = (): DictionaryIndex => ({
	version: 1,
	stocks: [],
	groups: [],
});

const inRange = (day: string, range: DateRange | undefined): boolean =>
	(!range?.from || day >= range.from) && (!range?.to || day <= range.to);

const yearInRange = (year: number, range: DateRange | undefined): boolean =>
	(!range?.from || year >= Number(range.from.slice(0, 4))) &&
	(!range?.to || year <= Number(range.to.slice(0, 4)));

export interface ReaderInternals {
	reader: DictionaryReader;
	readYears(ticker: string): Promise<number[]>;
	readYearFile(ticker: string, year: number): Promise<YearFile>;
	invalidate(): void;
}

export const createReaderInternals = (source: Source): ReaderInternals => {
	let eventLookup:
		| Promise<Map<string, { ticker: string; year: number }>>
		| undefined;

	const index = async () =>
		(await loadJson(source, paths.index(), DictionaryIndexSchema)) ??
		emptyIndex();

	const readYears = async (ticker: string) =>
		(await loadJson(source, paths.years(ticker), YearsManifestSchema))?.years ??
		[];

	const readYearFile = async (
		ticker: string,
		year: number,
	): Promise<YearFile> =>
		(await loadJson(source, paths.yearFile(ticker, year), YearFileSchema)) ?? {
			ticker,
			year,
			events: [],
			predictions: [],
		};

	const yearFiles = async (ticker: string, range?: DateRange) => {
		const years = (await readYears(ticker)).filter((y) =>
			yearInRange(y, range),
		);
		return Promise.all(years.map((y) => readYearFile(ticker, y)));
	};

	const buildLookup = async () => {
		const lookup = new Map<string, { ticker: string; year: number }>();
		const tickers = new Set((await index()).stocks.map((s) => s.ticker));
		for (const dir of (await source.listDirs?.("stocks")) ?? [])
			tickers.add(dir);
		for (const ticker of tickers) {
			for (const file of await yearFiles(ticker)) {
				for (const e of file.events)
					lookup.set(e.id, { ticker, year: file.year });
			}
		}
		return lookup;
	};

	const reader: DictionaryReader = {
		index,
		stock: async (ticker) =>
			(await index()).stocks.find((s) => s.ticker === ticker),
		events: async (ticker, range) => {
			const files = await yearFiles(ticker, range);
			return sortEvents(
				files.flatMap((f) => f.events).filter((e) => inRange(e.date, range)),
			);
		},
		event: async (id) => {
			eventLookup ??= buildLookup();
			const lookup = await eventLookup.catch((error: unknown) => {
				eventLookup = undefined;
				throw error;
			});
			const where = lookup.get(id);
			if (!where) return undefined;
			const file = await readYearFile(where.ticker, where.year);
			return file.events.find((e: Event) => e.id === id);
		},
		predictions: async (ticker, range) => {
			const files = await yearFiles(ticker, range);
			return sortPredictions(
				files
					.flatMap((f) => f.predictions)
					.filter((p: Prediction) =>
						inRange(p.source.publishedAt.slice(0, 10), range),
					),
			);
		},
		trends: async (ticker) =>
			(await loadJson(source, paths.trends(ticker), z.array(TrendSchema))) ??
			[],
		group: (id) => loadJson(source, paths.group(id), GroupSchema),
		prices: (ticker) =>
			loadJson(source, paths.prices(ticker), PricesFileSchema),
		runs: async () =>
			(await loadJson(source, paths.runs(), z.array(RunLogSchema))) ?? [],
		signals: (ticker) =>
			loadJson(source, paths.signals(ticker), SignalsFileSchema),
		methods: () => loadJson(source, paths.methods(), MethodsSummarySchema),
	};

	return {
		reader,
		readYears,
		readYearFile,
		invalidate: () => {
			eventLookup = undefined;
		},
	};
};

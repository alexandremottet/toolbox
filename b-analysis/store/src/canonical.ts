import type {
	Event,
	Group,
	Prediction,
	PricesFile,
	SharedTrend,
	Stock,
	Trend,
} from "@toolbox/b-analysis-core";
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
	MethodsSummary,
	RunLog,
	SignalsFile,
	YearFile,
} from "@toolbox/b-analysis-core";
import { z } from "zod";
import { YearsManifestSchema } from "./layout";
import type { YearsManifest } from "./layout";

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const by =
	<T>(...keys: ((item: T) => string)[]) =>
	(a: T, b: T): number => {
		for (const key of keys) {
			const c = cmp(key(a), key(b));
			if (c !== 0) return c;
		}
		return 0;
	};

export const uniqueSorted = (values: string[]): string[] =>
	[...new Set(values)].sort(cmp);

export const sortEvents = (events: Event[]): Event[] =>
	[...events].sort(
		by(
			(e) => e.date,
			(e) => e.id,
		),
	);

export const sortPredictions = (predictions: Prediction[]): Prediction[] =>
	[...predictions].sort(
		by(
			(p) => p.source.publishedAt,
			(p) => p.id,
		),
	);

export const sortTrends = (trends: Trend[]): Trend[] =>
	[...trends].sort(
		by(
			(t) => t.start,
			(t) => t.id,
		),
	);

export const sortSharedTrends = (shared: SharedTrend[]): SharedTrend[] =>
	shared
		.map((s) => ({
			...s,
			trendIds: uniqueSorted(s.trendIds),
			eventIds: uniqueSorted(s.eventIds),
		}))
		.sort(
			by(
				(s) => s.start,
				(s) => s.end,
				(s) => s.trendIds.join(","),
			),
		);

export const normalizeStock = (stock: Stock): Stock => ({
	...stock,
	groups: uniqueSorted(stock.groups),
});

export const normalizeIndex = (index: DictionaryIndex): DictionaryIndex => ({
	version: 1,
	stocks: index.stocks.map(normalizeStock).sort(by((s) => s.ticker)),
	groups: index.groups
		.map((g) => ({ ...g, members: uniqueSorted(g.members) }))
		.sort(by((g) => g.id)),
});

export const normalizeGroup = (group: Group): Group => ({
	...group,
	members: uniqueSorted(group.members),
	sharedTrends: sortSharedTrends(group.sharedTrends),
});

export const normalizeYearFile = (file: YearFile): YearFile => ({
	...file,
	events: sortEvents(file.events),
	predictions: sortPredictions(file.predictions),
});

export const normalizePrices = (file: PricesFile): PricesFile => {
	const byDate = new Map(file.points.map((p) => [p.date, p]));
	return { ...file, points: [...byDate.values()].sort(by((p) => p.date)) };
};

// zod rebuilds objects in schema key order, which gives a stable layout on disk.
const serialize = <S extends z.ZodTypeAny>(
	schema: S,
	value: z.input<S>,
): string => `${JSON.stringify(schema.parse(value), null, 2)}\n`;

export const serializers = {
	index: (v: DictionaryIndex) =>
		serialize(DictionaryIndexSchema, normalizeIndex(v)),
	yearFile: (v: YearFile) => serialize(YearFileSchema, normalizeYearFile(v)),
	years: (v: YearsManifest) =>
		serialize(YearsManifestSchema, {
			...v,
			years: [...new Set(v.years)].sort((a, b) => a - b),
		}),
	trends: (v: Trend[]) => serialize(z.array(TrendSchema), sortTrends(v)),
	group: (v: Group) => serialize(GroupSchema, normalizeGroup(v)),
	prices: (v: PricesFile) => serialize(PricesFileSchema, normalizePrices(v)),
	runs: (v: RunLog[]) => serialize(z.array(RunLogSchema), v),
	signals: (v: SignalsFile) => serialize(SignalsFileSchema, v),
	methods: (v: MethodsSummary) => serialize(MethodsSummarySchema, v),
};

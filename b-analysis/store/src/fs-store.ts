import {
	EventSchema,
	GroupRefSchema,
	PredictionSchema,
	PricesFileSchema,
	RunLogSchema,
	SharedTrendSchema,
	StockSchema,
	TrendSchema,
} from "@toolbox/b-analysis-core";
import type {
	DictionaryIndex,
	Event,
	Group,
	Prediction,
	YearFile,
} from "@toolbox/b-analysis-core";
import { serializers, uniqueSorted } from "./canonical";
import { createFsSource } from "./fs-source";
import { MAX_RUNS, paths, yearOf } from "./layout";
import { mergeEvent } from "./merge";
import { createReaderInternals } from "./reader";
import type { DictionaryWriter, UpsertResult } from "./types";

type Kind = "events" | "predictions";
type Item<K extends Kind> = K extends "events" ? Event : Prediction;

const syncStockGroups = (index: DictionaryIndex): DictionaryIndex => ({
	...index,
	stocks: index.stocks.map((s) => ({
		...s,
		groups: index.groups
			.filter((g) => g.members.includes(s.ticker))
			.map((g) => g.id),
	})),
});

export const createFsStore = (root: string): DictionaryWriter => {
	const fs = createFsSource(root);
	const internals = createReaderInternals(fs);
	const { reader } = internals;

	const writeIndex = (index: DictionaryIndex) =>
		fs.write(paths.index(), serializers.index(syncStockGroups(index)));

	const writeGroup = async (group: Group) => {
		await fs.write(paths.group(group.id), serializers.group(group));
		const index = await reader.index();
		const ref = GroupRefSchema.parse({
			id: group.id,
			name: group.name,
			members: group.members,
		});
		await writeIndex({
			...index,
			groups: [...index.groups.filter((g) => g.id !== group.id), ref],
		});
	};

	const requireGroup = async (id: string): Promise<Group> => {
		const group = await reader.group(id);
		if (!group) throw new Error(`Unknown group: ${id}`);
		return group;
	};

	const upsertInYears = async <K extends Kind>(
		ticker: string,
		kind: K,
		items: Item<K>[],
		prepare: (incoming: Item<K>, existing: Item<K> | undefined) => Item<K>,
		yearOfItem: (item: Item<K>) => number,
	): Promise<UpsertResult> => {
		const years = await internals.readYears(ticker);
		const files = new Map<number, YearFile>();
		for (const year of years)
			files.set(year, await internals.readYearFile(ticker, year));

		const where = new Map<string, number>();
		for (const [year, file] of files)
			for (const item of file[kind]) where.set(item.id, year);

		const list = (year: number): Item<K>[] => {
			let file = files.get(year);
			if (!file) {
				file = { ticker, year, events: [], predictions: [] };
				files.set(year, file);
			}
			return file[kind] as Item<K>[];
		};
		const setList = (year: number, next: Item<K>[]) => {
			const file = files.get(year);
			if (file) files.set(year, { ...file, [kind]: next });
		};

		const dirty = new Set<number>();
		let added = 0;
		let updated = 0;
		for (const incoming of items) {
			const oldYear = where.get(incoming.id);
			const existing =
				oldYear === undefined
					? undefined
					: list(oldYear).find((i) => i.id === incoming.id);
			const next = prepare(incoming, existing);
			const year = yearOfItem(next);
			if (existing && oldYear !== undefined) {
				if (
					oldYear === year &&
					JSON.stringify(existing) === JSON.stringify(next)
				)
					continue;
				updated++;
				setList(
					oldYear,
					list(oldYear).filter((i) => i.id !== incoming.id),
				);
				dirty.add(oldYear);
			} else {
				added++;
			}
			list(year).push(next);
			where.set(next.id, year);
			dirty.add(year);
		}
		if (dirty.size === 0) return { added, updated };

		for (const year of dirty) {
			const file = files.get(year);
			if (!file) continue;
			if (file.events.length === 0 && file.predictions.length === 0) {
				files.delete(year);
				await fs.remove(paths.yearFile(ticker, year));
			} else {
				await fs.write(
					paths.yearFile(ticker, year),
					serializers.yearFile(file),
				);
			}
		}
		await fs.write(
			paths.years(ticker),
			serializers.years({ ticker, years: [...files.keys()] }),
		);
		internals.invalidate();
		return { added, updated };
	};

	return {
		...reader,

		upsertStock: async (stock) => {
			const parsed = StockSchema.parse(stock);
			const index = await reader.index();
			await writeIndex({
				...index,
				stocks: [
					...index.stocks.filter((s) => s.ticker !== parsed.ticker),
					parsed,
				],
			});
			internals.invalidate();
		},

		upsertEvents: (ticker, events) =>
			upsertInYears(
				ticker,
				"events",
				events,
				(incoming, existing) =>
					mergeEvent(EventSchema.parse(incoming), existing),
				(e) => yearOf(e.date),
			),

		upsertPredictions: (ticker, predictions) =>
			upsertInYears(
				ticker,
				"predictions",
				predictions,
				(incoming) => PredictionSchema.parse(incoming),
				(p) => yearOf(p.source.publishedAt),
			),

		replaceTrends: (ticker, trends) =>
			fs.write(
				paths.trends(ticker),
				serializers.trends(trends.map((t) => TrendSchema.parse(t))),
			),

		upsertGroup: async (input) => {
			const ref = GroupRefSchema.parse({
				...input,
				members: uniqueSorted(input.members),
			});
			const existing = await reader.group(ref.id);
			await writeGroup({ ...ref, sharedTrends: existing?.sharedTrends ?? [] });
		},

		setSharedTrends: async (groupId, shared) => {
			const group = await requireGroup(groupId);
			await writeGroup({
				...group,
				sharedTrends: shared.map((s) => SharedTrendSchema.parse(s)),
			});
		},

		removeFromGroup: async (groupId, ticker) => {
			const group = await requireGroup(groupId);
			await writeGroup({
				...group,
				members: group.members.filter((m) => m !== ticker),
			});
		},

		writePrices: async (prices) => {
			const parsed = PricesFileSchema.parse(prices);
			await fs.write(paths.prices(parsed.ticker), serializers.prices(parsed));
		},

		writeSignals: (file) =>
			fs.write(paths.signals(file.ticker), serializers.signals(file)),

		writeMethods: (summary) =>
			fs.write(paths.methods(), serializers.methods(summary)),

		appendRun: async (run) => {
			const runs = [...(await reader.runs()), RunLogSchema.parse(run)];
			await fs.write(paths.runs(), serializers.runs(runs.slice(-MAX_RUNS)));
		},
	};
};

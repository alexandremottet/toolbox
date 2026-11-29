import { useQuery } from "@tanstack/react-query";
import type {
	Event,
	Prediction,
	PricesFile,
	Trend,
} from "@toolbox/b-analysis-core";
import { useDataSource } from "./source";

export type EventCopy = { event: Event; ticker: string };

export const useIndex = () => {
	const { reader } = useDataSource();
	return useQuery({ queryKey: ["index"], queryFn: () => reader.index() });
};

export const useStock = (ticker: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["stock", ticker],
		queryFn: async () => (await reader.stock(ticker)) ?? null,
	});
};

export const useEvents = (ticker: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["events", ticker],
		queryFn: () => reader.events(ticker),
	});
};

export const useEvent = (id: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["event", id],
		queryFn: async () => (await reader.event(id)) ?? null,
	});
};

export const usePredictions = (ticker: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["predictions", ticker],
		queryFn: () => reader.predictions(ticker),
	});
};

export const useTrends = (ticker: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["trends", ticker],
		queryFn: () => reader.trends(ticker),
	});
};

export const usePrices = (ticker: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["prices", ticker],
		queryFn: async () => (await reader.prices(ticker)) ?? null,
	});
};

export const useGroup = (id: string) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["group", id],
		queryFn: async () => (await reader.group(id)) ?? null,
	});
};

export const useRuns = () => {
	const { reader } = useDataSource();
	const index = useIndex();
	// An empty dictionary has no runs.json yet; skip the request rather than log a 404.
	return useQuery({
		queryKey: ["runs"],
		enabled: (index.data?.stocks.length ?? 0) > 0,
		queryFn: () => reader.runs(),
	});
};

const useTickers = () => {
	const index = useIndex();
	return { index, tickers: index.data?.stocks.map((s) => s.ticker) ?? [] };
};

// Cross-stock views (home, explore, moves, search) need every stock's files at once.
export const useAllEvents = () => {
	const { reader } = useDataSource();
	const { index, tickers } = useTickers();
	return useQuery({
		queryKey: ["allEvents", tickers],
		enabled: index.isSuccess,
		queryFn: async (): Promise<EventCopy[]> => {
			const lists = await Promise.all(
				tickers.map(async (t) => ({ t, events: await reader.events(t) })),
			);
			return lists.flatMap(({ t, events }) =>
				events.map((event) => ({ event, ticker: t })),
			);
		},
	});
};

export const useAllPredictions = () => {
	const { reader } = useDataSource();
	const { index, tickers } = useTickers();
	return useQuery({
		queryKey: ["allPredictions", tickers],
		enabled: index.isSuccess,
		queryFn: async (): Promise<Prediction[]> =>
			(await Promise.all(tickers.map((t) => reader.predictions(t)))).flat(),
	});
};

export const useAllTrends = () => {
	const { reader } = useDataSource();
	const { index, tickers } = useTickers();
	return useQuery({
		queryKey: ["allTrends", tickers],
		enabled: index.isSuccess,
		queryFn: async (): Promise<Trend[]> =>
			(await Promise.all(tickers.map((t) => reader.trends(t)))).flat(),
	});
};

export const useAllPrices = (wanted?: string[]) => {
	const { reader } = useDataSource();
	const { index, tickers } = useTickers();
	const list = wanted ?? tickers;
	return useQuery({
		queryKey: ["allPrices", list],
		enabled: index.isSuccess,
		queryFn: async (): Promise<Record<string, PricesFile>> => {
			const files = await Promise.all(list.map((t) => reader.prices(t)));
			const out: Record<string, PricesFile> = {};
			for (const f of files) if (f) out[f.ticker] = f;
			return out;
		},
	});
};

export const useMethods = () => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["methods"],
		queryFn: async () => (await reader.methods()) ?? null,
	});
};

export const useSignals = (ticker: string | undefined) => {
	const { reader } = useDataSource();
	return useQuery({
		queryKey: ["signals", ticker],
		enabled: ticker !== undefined,
		queryFn: async () =>
			ticker ? ((await reader.signals(ticker)) ?? null) : null,
	});
};

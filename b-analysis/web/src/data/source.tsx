import type { DictionaryReader } from "@toolbox/b-analysis-store/http";
import { createHttpReader } from "@toolbox/b-analysis-store/http";
import { type ReactNode, createContext, useContext, useMemo } from "react";
import { getDataBaseUrl, getDataFetch } from "../platform";

export type DataSource = { reader: DictionaryReader; baseUrl: Promise<string> };

// The base URL may only be known asynchronously (desktop shell), so every call waits for it once.
export const lazyReader = (baseUrl: Promise<string>): DictionaryReader => {
	const reader = baseUrl.then((url) => createHttpReader(url, getDataFetch()));
	return {
		index: async () => (await reader).index(),
		stock: async (t) => (await reader).stock(t),
		events: async (t, r) => (await reader).events(t, r),
		event: async (id) => (await reader).event(id),
		predictions: async (t, r) => (await reader).predictions(t, r),
		trends: async (t) => (await reader).trends(t),
		group: async (id) => (await reader).group(id),
		prices: async (t) => (await reader).prices(t),
		runs: async () => (await reader).runs(),
		signals: async (t) => (await reader).signals(t),
		methods: async () => (await reader).methods(),
	};
};

const Ctx = createContext<DataSource | null>(null);

export const DataSourceProvider = ({
	children,
	source,
}: { children: ReactNode; source?: DataSource }) => {
	const value = useMemo<DataSource>(() => {
		if (source) return source;
		const baseUrl = getDataBaseUrl();
		return { reader: lazyReader(baseUrl), baseUrl };
	}, [source]);
	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useDataSource = (): DataSource => {
	const value = useContext(Ctx);
	if (!value) throw new Error("useDataSource needs a <DataSourceProvider>");
	return value;
};

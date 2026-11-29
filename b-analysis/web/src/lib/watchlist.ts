import { useCallback, useSyncExternalStore } from "react";
import { readStorage, writeStorage } from "./storage";

const KEY = "bana.watchlist";
const listeners = new Set<() => void>();
let cache: { raw: string | null; list: string[] } = { raw: null, list: [] };

const snapshot = (): string[] => {
	const raw = readStorage(KEY);
	if (raw !== cache.raw) {
		let list: string[] = [];
		try {
			const parsed: unknown = JSON.parse(raw ?? "[]");
			if (Array.isArray(parsed))
				list = parsed.filter((x): x is string => typeof x === "string");
		} catch {
			list = [];
		}
		cache = { raw, list };
	}
	return cache.list;
};

const subscribe = (fn: () => void) => {
	listeners.add(fn);
	return () => listeners.delete(fn);
};

export const useWatchlist = () => {
	const list = useSyncExternalStore(subscribe, snapshot, snapshot);
	const toggle = useCallback((ticker: string) => {
		const current = snapshot();
		const next = current.includes(ticker)
			? current.filter((t) => t !== ticker)
			: [...current, ticker];
		writeStorage(KEY, JSON.stringify(next));
		for (const fn of listeners) fn();
	}, []);
	return { list, has: (ticker: string) => list.includes(ticker), toggle };
};

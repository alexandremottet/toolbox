import type {
	EventCategory,
	Group,
	Localized,
	SharedTrend,
	Trend,
} from "@toolbox/b-analysis-core";
import { diffCalendarDays } from "./dates";

export interface DriverEvent {
	id: string;
	date: string;
	category: EventCategory;
	title?: Localized;
}

export interface SharedTrendOptions {
	/** each trend must overlap at least this share of the other's duration */
	minOverlap: number;
	/** same-category drivers count as shared within this many calendar days */
	categoryWindowDays: number;
}

export const SHARED_TREND_DEFAULTS: SharedTrendOptions = {
	minOverlap: 0.6,
	categoryWindowDays: 5,
};

const span = (start: string, end: string) =>
	Math.max(1, diffCalendarDays(end, start));

/** min(overlap / durationA, overlap / durationB), in calendar days. */
export const overlapShare = (
	a: { start: string; end: string },
	b: { start: string; end: string },
): number => {
	const start = a.start > b.start ? a.start : b.start;
	const end = a.end < b.end ? a.end : b.end;
	if (end < start) return 0;
	const inter = start === end ? 0 : diffCalendarDays(end, start);
	return Math.min(inter / span(a.start, a.end), inter / span(b.start, b.end));
};

interface Node {
	ticker: string;
	trend: Trend;
	drivers: DriverEvent[];
}

const driversOf = (t: Trend, events: readonly DriverEvent[]): DriverEvent[] => {
	const byId = new Map(events.map((e) => [e.id, e]));
	return t.drivers.flatMap((id) => {
		const e = byId.get(id);
		return e ? [e] : [];
	});
};

const sharedDrivers = (a: Node, b: Node, windowDays: number): string[] => {
	const out = new Set<string>();
	const bIds = new Set(b.trend.drivers);
	for (const id of a.trend.drivers) if (bIds.has(id)) out.add(id);
	for (const x of a.drivers) {
		for (const y of b.drivers) {
			if (
				x.category === y.category &&
				Math.abs(diffCalendarDays(x.date, y.date)) <= windowDays
			) {
				out.add(x.id);
				out.add(y.id);
			}
		}
	}
	return [...out];
};

/**
 * Same-direction trends of different group members that overlap in time and whose drivers
 * share an event (or an event of the same category within a few days). Linked trends are
 * clustered; commonReason is left to the analyzer (prefilled with the first shared event's title).
 */
export function sharedTrends(
	group: Group,
	trendsByTicker: ReadonlyMap<string, readonly Trend[]>,
	eventsByTicker: ReadonlyMap<string, readonly DriverEvent[]>,
	opts: Partial<SharedTrendOptions> = {},
): SharedTrend[] {
	const o = { ...SHARED_TREND_DEFAULTS, ...opts };
	const nodes: Node[] = [];
	for (const ticker of new Set(group.members)) {
		const events = eventsByTicker.get(ticker) ?? [];
		for (const trend of trendsByTicker.get(ticker) ?? []) {
			nodes.push({ ticker, trend, drivers: driversOf(trend, events) });
		}
	}
	const parent = nodes.map((_, i) => i);
	const find = (i: number): number => {
		let r = i;
		while (parent[r] !== r) r = parent[r] as number;
		parent[i] = r;
		return r;
	};
	const links = new Map<number, Set<string>>();
	for (let i = 0; i < nodes.length; i++) {
		for (let j = i + 1; j < nodes.length; j++) {
			const a = nodes[i] as Node;
			const b = nodes[j] as Node;
			if (a.ticker === b.ticker || a.trend.direction !== b.trend.direction)
				continue;
			if (overlapShare(a.trend, b.trend) < o.minOverlap) continue;
			const shared = sharedDrivers(a, b, o.categoryWindowDays);
			if (shared.length === 0) continue;
			for (const k of [i, j]) {
				const s = links.get(k) ?? new Set<string>();
				for (const id of shared) s.add(id);
				links.set(k, s);
			}
			parent[find(i)] = find(j);
		}
	}
	const clusters = new Map<number, number[]>();
	for (const i of links.keys()) {
		const r = find(i);
		clusters.set(r, [...(clusters.get(r) ?? []), i]);
	}
	const out: SharedTrend[] = [];
	for (const members of clusters.values()) {
		const ms = members.map((i) => nodes[i] as Node);
		if (new Set(ms.map((m) => m.ticker)).size < 2) continue;
		const starts = ms.map((m) => m.trend.start).sort();
		const ends = ms.map((m) => m.trend.end).sort();
		const latestStart = starts[starts.length - 1] as string;
		const earliestEnd = ends[0] as string;
		const [start, end] =
			latestStart <= earliestEnd
				? [latestStart, earliestEnd]
				: [starts[0] as string, ends[ends.length - 1] as string];
		const eventIds = [
			...new Set(members.flatMap((i) => [...(links.get(i) ?? [])])),
		].sort();
		const allEvents = new Map(
			ms.flatMap((m) => m.drivers.map((e) => [e.id, e] as const)),
		);
		const first = eventIds
			.flatMap((id) => {
				const e = allEvents.get(id);
				return e ? [e] : [];
			})
			.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];
		out.push({
			trendIds: ms.map((m) => m.trend.id).sort(),
			start,
			end,
			direction: (ms[0] as Node).trend.direction,
			commonReason: first?.title ?? { en: "", fr: "" },
			eventIds,
		});
	}
	return out.sort((a, b) =>
		a.start < b.start ? -1 : a.start > b.start ? 1 : 0,
	);
}

import { applyManual } from "@toolbox/b-analysis-core";
import { diffCalendarDays, sortedBars } from "@toolbox/b-analysis-quant";
import type { Prepared, StockInput } from "./types";

export function prepare(input: StockInput): Prepared {
	const sorted = sortedBars(input.bars);
	const events = input.events.map(applyManual);
	const eventAt = new Map<string, (typeof events)[number]>();
	for (const e of events) {
		const s = e.reaction?.sessionDate;
		if (!s) continue;
		const prev = eventAt.get(s);
		// keep the most confident event for a session
		if (!prev || e.confidence > prev.confidence) eventAt.set(s, e);
	}
	return {
		...input,
		events,
		sorted,
		dates: sorted.map((b) => b.date),
		eventAt,
	};
}

/** Earnings reactions closer than 5 calendar days are the same announcement; keep the first. */
export function dedupeSessions<T extends { session: string }>(
	rows: readonly T[],
): T[] {
	const sorted = [...rows].sort((a, b) =>
		a.session < b.session ? -1 : a.session > b.session ? 1 : 0,
	);
	const out: T[] = [];
	for (const r of sorted) {
		const last = out[out.length - 1];
		if (last && diffCalendarDays(r.session, last.session) < 5) continue;
		out.push(r);
	}
	return out;
}

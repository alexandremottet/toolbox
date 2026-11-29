import { diffCalendarDays, lowerBound, sortedUnique } from "./dates";

export interface MacroDate {
	date: string;
	label: string;
}

// Business-day index counted from Monday 1970-01-05; a weekend day maps to the next Monday.
const businessIndex = (d: string): number => {
	const n = diffCalendarDays(d, "1970-01-05");
	const weeks = Math.floor(n / 7);
	return weeks * 5 + Math.min(n - weeks * 7, 5);
};

/**
 * Other events and macro dates that fall in `window` (trading-day offsets, e.g. [-1, 1])
 * around `sessionDate`. Offsets use `days` when given, otherwise Monday–Friday business days.
 * Returns event ids, then macro labels.
 */
export function confounders(
	sessionDate: string,
	window: [number, number],
	others: readonly { id: string; sessionDate: string }[],
	macro: readonly MacroDate[],
	days?: readonly string[],
): string[] {
	const sorted = days ? sortedUnique(days) : undefined;
	const index = sorted ? (d: string) => lowerBound(sorted, d) : businessIndex;
	const lo = Math.min(window[0], window[1]);
	const hi = Math.max(window[0], window[1]);
	const e = index(sessionDate);
	const inWindow = (d: string) => {
		const off = index(d) - e;
		return off >= lo && off <= hi;
	};
	const out = new Set<string>();
	for (const o of others) if (inWindow(o.sessionDate)) out.add(o.id);
	for (const m of macro) if (inWindow(m.date)) out.add(m.label);
	return [...out];
}

// biome-ignore format: one row per year
const FOMC = [
  '2019-01-30', '2019-03-20', '2019-05-01', '2019-06-19', '2019-07-31', '2019-09-18', '2019-10-30', '2019-12-11',
  '2020-01-29', '2020-03-03', '2020-03-15', '2020-03-23', '2020-04-29', '2020-06-10', '2020-07-29', '2020-09-16', '2020-11-05', '2020-12-16',
  '2021-01-27', '2021-03-17', '2021-04-28', '2021-06-16', '2021-07-28', '2021-09-22', '2021-11-03', '2021-12-15',
  '2022-01-26', '2022-03-16', '2022-05-04', '2022-06-15', '2022-07-27', '2022-09-21', '2022-11-02', '2022-12-14',
  '2023-02-01', '2023-03-22', '2023-05-03', '2023-06-14', '2023-07-26', '2023-09-20', '2023-11-01', '2023-12-13',
  '2024-01-31', '2024-03-20', '2024-05-01', '2024-06-12', '2024-07-31', '2024-09-18', '2024-11-07', '2024-12-18',
  '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10',
  '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
] as const

/**
 * FOMC statement (decision) days 2019–2026, including the unscheduled 2020 meetings
 * (Mar 3, Sun Mar 15, Mar 23). Static: the free FMP plan has no economic calendar.
 */
export const fomcDates: readonly MacroDate[] = FOMC.map((date) => ({
	date,
	label: `FOMC ${date}`,
}));

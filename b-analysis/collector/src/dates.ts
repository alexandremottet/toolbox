import { addDays, format, parseISO, subYears } from "date-fns";
import type { DateWindow } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

const partsIn = (utcMs: number, timeZone: string) => {
	const f = new Intl.DateTimeFormat("en-US", {
		timeZone,
		hourCycle: "h23",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
	const p = Object.fromEntries(
		f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]),
	);
	return {
		y: Number(p.year),
		mo: Number(p.month),
		d: Number(p.day),
		h: Number(p.hour),
		mi: Number(p.minute),
		s: Number(p.second),
	};
};

const offsetMinutes = (utcMs: number, timeZone: string): number => {
	const p = partsIn(utcMs, timeZone);
	const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
	return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60_000);
};

const LOCAL_RE =
	/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/;

export const localToIso = (local: string, timeZone: string): string => {
	if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(local.trim()))
		return new Date(local).toISOString();
	const m = LOCAL_RE.exec(local.trim());
	if (!m) throw new Error(`unparseable date ${local}`);
	const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0)) as [
		number,
		number,
		number,
		number,
		number,
		number,
	];
	const guess = Date.UTC(y, mo - 1, d, h, mi, s);
	let off = offsetMinutes(guess, timeZone);
	off = offsetMinutes(guess - off * 60_000, timeZone);
	const sign = off < 0 ? "-" : "+";
	const abs = Math.abs(off);
	return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
};

export const localDate = (iso: string, timeZone: string): string => {
	const p = partsIn(new Date(iso).getTime(), timeZone);
	return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
};

export const gdeltToIso = (seen: string): string => {
	const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(seen);
	if (!m) throw new Error(`unparseable GDELT seendate ${seen}`);
	return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
};

export const yearBefore = (date: string): string =>
	format(subYears(parseISO(date), 1), "yyyy-MM-dd");

export const shiftDate = (date: string, days: number): string =>
	format(addDays(parseISO(date), days), "yyyy-MM-dd");

export const mergeWindows = (windows: DateWindow[]): DateWindow[] => {
	const sorted = [...windows].sort((a, b) => a.from.localeCompare(b.from));
	const out: DateWindow[] = [];
	for (const w of sorted) {
		const last = out[out.length - 1];
		if (last && w.from <= shiftDate(last.to, 1)) {
			if (w.to > last.to) last.to = w.to;
		} else out.push({ ...w });
	}
	return out;
};

export const clipWindows = (
	windows: DateWindow[],
	from: string,
	to: string,
): DateWindow[] =>
	mergeWindows(windows)
		.map((w) => ({
			from: w.from < from ? from : w.from,
			to: w.to > to ? to : w.to,
		}))
		.filter((w) => w.from <= w.to);

export const inWindows = (date: string, windows: DateWindow[]): boolean =>
	windows.some((w) => date >= w.from && date <= w.to);

import type { PriceBar } from "@toolbox/b-analysis-core";
import type { FmpSplit } from "@toolbox/b-analysis-fmp";
import { shiftDate } from "./dates";
import type { Bundle, QualityReport } from "./types";

const MAX_ABS_RETURN = 0.4;
const SPLIT_SLACK_DAYS = 3;
const MAX_LISTED = 5;

export type QualityInput = Pick<
	Bundle,
	"stock" | "range" | "prices" | "market" | "news" | "splits" | "needsWindows"
>;

const list = (xs: string[]) =>
	xs.length > MAX_LISTED
		? `${xs.slice(0, MAX_LISTED).join(", ")} (+${xs.length - MAX_LISTED})`
		: xs.join(", ");

const weekday = (date: string): boolean => {
	const [y, m, d] = date.split("-").map(Number) as [number, number, number];
	const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	return dow !== 0 && dow !== 6;
};

const missingVsCalendar = (
	prices: PriceBar[],
	calendar: PriceBar[],
): string[] => {
	const first = prices[0]?.date;
	const last = prices[prices.length - 1]?.date;
	if (!first || !last) return [];
	const have = new Set(prices.map((p) => p.date));
	if (calendar.length > 0) {
		return calendar
			.map((c) => c.date)
			.filter((d) => d >= first && d <= last && !have.has(d));
	}
	const missing: string[] = [];
	let gap: string[] = [];
	for (let d = first; d <= last; d = shiftDate(d, 1)) {
		if (!weekday(d)) continue;
		if (have.has(d)) {
			// Without a benchmark calendar, only runs of 3+ weekdays are suspicious (holidays are 1-2).
			if (gap.length >= 3) missing.push(...gap);
			gap = [];
		} else gap.push(d);
	}
	return missing;
};

const nearSplit = (date: string, splits: FmpSplit[]): FmpSplit | undefined =>
	splits.find((s) => {
		const d = s.date.slice(0, 10);
		return (
			d >= shiftDate(date, -SPLIT_SLACK_DAYS) &&
			d <= shiftDate(date, SPLIT_SLACK_DAYS)
		);
	});

export const qualityReport = (
	b: QualityInput,
	now: Date = new Date(),
): QualityReport => {
	const errors: string[] = [];
	const warnings: string[] = [];
	const t = b.stock.ticker;

	if (b.prices.length === 0) errors.push(`${t}: no price data`);
	if (b.market.length === 0)
		warnings.push(`${b.stock.benchmark}: no benchmark price data`);

	const seen = new Set<string>();
	const dupes = new Set<string>();
	for (const p of b.prices) (seen.has(p.date) ? dupes : seen).add(p.date);
	if (dupes.size > 0) errors.push(`${t}: duplicated dates ${list([...dupes])}`);

	const nonPositive = b.prices
		.filter((p) => !(p.adjClose > 0))
		.map((p) => p.date);
	if (nonPositive.length > 0)
		errors.push(`${t}: adjClose <= 0 on ${list(nonPositive)}`);

	for (let i = 1; i < b.prices.length; i++) {
		const prev = b.prices[i - 1];
		const cur = b.prices[i];
		if (!prev || !cur || !(prev.adjClose > 0) || !(cur.adjClose > 0)) continue;
		const r = cur.adjClose / prev.adjClose - 1;
		if (Math.abs(r) <= MAX_ABS_RETURN) continue;
		const pct = `${(r * 100).toFixed(1)}%`;
		const split = nearSplit(cur.date, b.splits);
		if (split)
			errors.push(
				`${t}: ${pct} on ${cur.date} next to a ${split.numerator}:${split.denominator} split, prices look unadjusted`,
			);
		else
			warnings.push(
				`${t}: daily return ${pct} on ${cur.date}, check the adjustment`,
			);
	}

	const missing = missingVsCalendar(b.prices, b.market);
	if (missing.length > 0)
		warnings.push(
			`${t}: ${missing.length} missing trading days: ${list(missing)}`,
		);

	const future = b.news.filter((a) => new Date(a.publishedAt) > now);
	if (future.length > 0)
		warnings.push(
			`${future.length} articles dated in the future: ${list(future.map((a) => a.url))}`,
		);

	const firstBar = b.prices[0]?.date;
	// Prices that start well after the requested start mean the company was listed later.
	const listedAfter =
		firstBar && firstBar > shiftDate(b.range.from, -330) ? firstBar : undefined;
	const tooOld = b.news.filter(
		(a) =>
			a.publishedAt.slice(0, 10) < "1990-01-01" ||
			(listedAfter !== undefined &&
				a.publishedAt.slice(0, 10) < shiftDate(listedAfter, -90)),
	);
	if (tooOld.length > 0)
		warnings.push(
			`${tooOld.length} articles dated before ${t} existed: ${list(tooOld.map((a) => a.url))}`,
		);

	const withBody = b.news.filter(
		(a) => a.body !== undefined && a.body !== "",
	).length;
	const bodyShare = b.news.length === 0 ? 0 : withBody / b.news.length;
	if (!b.needsWindows && b.news.length > 0 && withBody === 0)
		warnings.push(
			`${t}: no article has a body, the analyzer will work from headlines only`,
		);

	return {
		errors,
		warnings,
		stats: {
			tradingDays: b.prices.length,
			missingDays: missing.length,
			duplicateDates: dupes.size,
			articles: b.news.length,
			withBody,
			bodyShare,
		},
	};
};

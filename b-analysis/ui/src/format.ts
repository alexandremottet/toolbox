import type { Lang } from "@toolbox/b-analysis-core";

export const localeOf = (lang: Lang): string =>
	lang === "fr" ? "fr-FR" : "en-US";

export const formatPct = (value: number, lang: Lang, digits = 1): string =>
	new Intl.NumberFormat(localeOf(lang), {
		style: "percent",
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		signDisplay: "exceptZero",
	})
		.format(value)
		.replace("-", "−");

export const formatMoney = (
	value: number,
	currency: string,
	lang: Lang,
	opts: { compact?: boolean; digits?: number } = {},
): string =>
	new Intl.NumberFormat(localeOf(lang), {
		style: "currency",
		currency,
		notation: opts.compact ? "compact" : "standard",
		maximumFractionDigits: opts.digits ?? (opts.compact ? 1 : 2),
		minimumFractionDigits: opts.compact ? 0 : (opts.digits ?? 2),
	}).format(value);

export const formatNumber = (value: number, lang: Lang, digits = 1): string =>
	new Intl.NumberFormat(localeOf(lang), {
		maximumFractionDigits: digits,
	}).format(value);

const isoParts = (iso: string): [number, number, number] => {
	const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
	return [y ?? 1970, m ?? 1, d ?? 1];
};

export const formatDate = (
	iso: string,
	lang: Lang,
	style: "short" | "long" = "short",
): string => {
	const [y, m, d] = isoParts(iso);
	return new Intl.DateTimeFormat(localeOf(lang), {
		timeZone: "UTC",
		day: "numeric",
		month: style === "long" ? "long" : "short",
		year: "numeric",
	}).format(Date.UTC(y, m - 1, d));
};

export const signTone = (value: number): "up" | "down" | "flat" =>
	value > 0 ? "up" : value < 0 ? "down" : "flat";

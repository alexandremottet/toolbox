import { z } from "zod";

const assertSegment = (kind: string, value: string): string => {
	if (!value || value === "." || value === ".." || /[/\\]/.test(value)) {
		throw new Error(
			`Invalid ${kind} for a dictionary path: ${JSON.stringify(value)}`,
		);
	}
	return value;
};

const stockDir = (ticker: string) =>
	`stocks/${assertSegment("ticker", ticker)}`;

export const paths = {
	index: () => "index.json",
	runs: () => "runs.json",
	years: (ticker: string) => `${stockDir(ticker)}/years.json`,
	yearFile: (ticker: string, year: number) =>
		`${stockDir(ticker)}/events/${year}.json`,
	trends: (ticker: string) => `${stockDir(ticker)}/trends.json`,
	prices: (ticker: string) => `${stockDir(ticker)}/prices.json`,
	group: (id: string) => `groups/${assertSegment("group id", id)}.json`,
	signals: (ticker: string) => `${stockDir(ticker)}/signals.json`,
	methods: () => "methods/summary.json",
};

export const YearsManifestSchema = z.object({
	ticker: z.string(),
	years: z.array(z.number().int()),
});
export type YearsManifest = z.infer<typeof YearsManifestSchema>;

export const MAX_RUNS = 200;

export const yearOf = (isoDateOrDateTime: string): number => {
	const match = /^(\d{4})-/.exec(isoDateOrDateTime);
	if (!match?.[1])
		throw new Error(
			`Cannot read a year from ${JSON.stringify(isoDateOrDateTime)}`,
		);
	return Number(match[1]);
};

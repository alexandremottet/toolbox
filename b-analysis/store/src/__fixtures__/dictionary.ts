import { loc } from "@toolbox/b-analysis-core";
import type {
	Event,
	Prediction,
	PricesFile,
	RunLog,
	Stock,
	Trend,
} from "@toolbox/b-analysis-core";

export const stock = (ticker: string, extra: Partial<Stock> = {}): Stock => ({
	ticker,
	fmpSymbol: ticker,
	name: `${ticker} Inc.`,
	exchange: "NASDAQ",
	currency: "USD",
	timezone: "America/New_York",
	benchmark: "SPY",
	groups: [],
	...extra,
});

export const event = (
	id: string,
	date: string,
	extra: Partial<Event> = {},
): Event => ({
	id,
	tickers: ["AAPL"],
	date,
	category: "earnings",
	title: loc(`Title ${id}`, `Titre ${id}`),
	summary: loc("Summary", "Résumé"),
	reasoning: loc("Because", "Parce que"),
	sources: [
		{
			url: `https://example.com/${id}`,
			publisher: "Example",
			publishedAt: `${date}T13:00:00Z`,
			title: `Source ${id}`,
			kind: "fmp_news",
		},
	],
	expectedImpact: "up",
	confidence: 0.7,
	expectations: [],
	confounded: false,
	confoundedBy: [],
	...extra,
});

export const prediction = (id: string, publishedAt: string): Prediction => ({
	id,
	ticker: "AAPL",
	source: {
		url: `https://example.com/p/${id}`,
		publisher: "Analyst Weekly",
		publishedAt,
		title: `Call ${id}`,
		kind: "fmp_article",
	},
	claim: loc("Shares will rise", "Le titre va monter"),
	quote: "We expect upside.",
	direction: "up",
	horizonDays: 20,
	confidence: 0.6,
	verdict: "pending",
});

export const trend = (id: string, start: string, end: string): Trend => ({
	id,
	ticker: "AAPL",
	start,
	end,
	direction: "up",
	changePct: 0.12,
	maxDrawdownPct: -0.03,
	drivers: ["e1"],
	reason: loc("Strong earnings", "Bons résultats"),
});

export const prices = (): PricesFile => ({
	ticker: "AAPL",
	benchmark: "SPY",
	currency: "USD",
	points: [
		{ date: "2024-01-03", close: 184.25, volume: 58414500, benchmark: 468.79 },
		{ date: "2024-01-02", close: 185.64, volume: 82488700, benchmark: 472.65 },
	],
});

export const run = (at: string): RunLog => ({
	ticker: "AAPL",
	at,
	from: "2020-01-01",
	to: "2024-12-31",
	moves: 12,
	events: { added: 3, updated: 1 },
	predictions: { added: 2, updated: 0, scored: 1 },
	llmCalls: 4,
	llmCacheHits: 1,
	fmpCalls: 6,
	warnings: [],
});

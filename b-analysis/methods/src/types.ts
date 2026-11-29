import type {
	Event,
	Localized,
	MethodId,
	Prediction,
	PriceBar,
	Signal,
	Stock,
} from "@toolbox/b-analysis-core";
import { MARKETS, type MarketSpec } from "@toolbox/b-analysis-quant";

export interface GradeRow {
	date: string;
	strongBuy: number;
	buy: number;
	hold: number;
	sell: number;
	strongSell: number;
}

export interface EarningsDate {
	/** first session that could react */
	session: string;
	source: "sec" | "fmp" | "event";
}

export interface StockInput {
	stock: Stock;
	/** split- and dividend-adjusted daily bars, any order */
	bars: PriceBar[];
	events: Event[];
	predictions: Prediction[];
	earnings: EarningsDate[];
	grades: GradeRow[];
	market?: MarketSpec;
}

/** A signal before it is judged. */
export type Draft = Omit<Signal, "id" | "verdict" | "outcome" | "regime">;

export interface Prepared extends StockInput {
	sorted: PriceBar[];
	dates: string[];
	/** event at each reaction session */
	eventAt: Map<string, Event>;
}

export interface Method {
	id: MethodId;
	draft(input: Prepared): Draft[];
}

export const loc = (en: string, fr: string): Localized => ({ en, fr });

export const pct = (x: number, digits = 1): string =>
	`${x >= 0 ? "+" : ""}${(x * 100).toFixed(digits)}%`;
export const pctFr = (x: number, digits = 1): string =>
	`${x >= 0 ? "+" : ""}${(x * 100).toFixed(digits).replace(".", ",")} %`;

export const marketOf = (
	input: Pick<StockInput, "stock" | "market">,
): MarketSpec =>
	input.market ??
	Object.values(MARKETS).find((m) => m.tz === input.stock.timezone) ?? {
		tz: input.stock.timezone,
		open: "09:30",
		close: "16:00",
	};

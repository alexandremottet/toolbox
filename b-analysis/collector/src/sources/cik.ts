import { z } from "zod";
import { DAY, cached } from "../cache";
import type { Net } from "../net";
import type { StockRef } from "../types";
import { type SecHttp, TICKERS_URL } from "./sec-http";

export const STATIC_CIKS: Record<string, string> = {
	AAPL: "0000320193",
	NVDA: "0001045810",
	ASML: "0000937966",
};

const TickersSchema = z.record(
	z.object({
		cik_str: z.union([z.number(), z.string()]),
		ticker: z.string(),
		title: z.string(),
	}),
);

export const padCik = (cik: string | number): string =>
	String(cik).replace(/\D/g, "").padStart(10, "0");

const baseTicker = (s: string) =>
	s.split(".")[0]?.toUpperCase() ?? s.toUpperCase();

export const resolveCik = async (
	stock: StockRef,
	net: Net,
	sec: SecHttp,
): Promise<string | undefined> => {
	if (stock.cik) return padCik(stock.cik);
	const wanted = [stock.ticker.toUpperCase(), baseTicker(stock.fmpSymbol)];
	for (const t of wanted) {
		const hit = STATIC_CIKS[t];
		if (hit) return hit;
	}
	const table = await cached({
		path: `${net.cacheDir}/sec/company_tickers.json`,
		ttlMs: 30 * DAY,
		schema: TickersSchema,
		now: net.now,
		offline: net.offline,
		load: async () => TickersSchema.parse(await sec.json(TICKERS_URL)),
	});
	for (const t of wanted) {
		const row = Object.values(table).find((r) => r.ticker.toUpperCase() === t);
		if (row) return padCik(row.cik_str);
	}
	return undefined;
};

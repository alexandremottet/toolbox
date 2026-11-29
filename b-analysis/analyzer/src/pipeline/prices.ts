import type { Bundle } from "@toolbox/b-analysis-collector";
import type { PricesFile } from "@toolbox/b-analysis-core";

/** Adjusted closes with the benchmark aligned by date; older points already on disk are kept. */
export const pricesFile = (
	bundle: Bundle,
	existing: PricesFile | undefined,
): PricesFile => {
	const bars = [
		...new Map(bundle.prices.map((b) => [b.date, b])).values(),
	].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
	const bench = new Map(bundle.market.map((b) => [b.date, b.adjClose]));
	const first = bars[0]?.date;
	const older =
		first && existing ? existing.points.filter((p) => p.date < first) : [];
	return {
		ticker: bundle.stock.ticker,
		benchmark: bundle.stock.benchmark,
		currency: bundle.stock.currency,
		points: [
			...older,
			...bars.map((b) => {
				const m = bench.get(b.date);
				return {
					date: b.date,
					close: b.adjClose,
					volume: b.volume,
					...(m !== undefined ? { benchmark: m } : {}),
				};
			}),
		],
	};
};

import type { Stock } from "@toolbox/b-analysis-core";
import { MARKETS, type MarketSpec } from "@toolbox/b-analysis-quant";

export const marketOf = (stock: Pick<Stock, "timezone">): MarketSpec => {
	const known = Object.values(MARKETS).find((m) => m.tz === stock.timezone);
	return known ?? { tz: stock.timezone, open: "09:30", close: "16:00" };
};

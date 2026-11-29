import { z } from "zod";

const optNum = z.number().nullish();
const optStr = z.string().nullish();

export const FmpProfileSchema = z
	.object({
		symbol: z.string(),
		companyName: z.string(),
		currency: z.string(),
		exchange: z.string(),
		exchangeFullName: optStr,
		industry: optStr,
		sector: optStr,
		country: optStr,
		cik: optStr,
		isin: optStr,
		ipoDate: optStr,
		website: optStr,
		description: optStr,
		image: optStr,
		price: optNum,
		marketCap: optNum,
		beta: optNum,
		isEtf: z.boolean().nullish(),
		isAdr: z.boolean().nullish(),
		isFund: z.boolean().nullish(),
		isActivelyTrading: z.boolean().nullish(),
	})
	.passthrough();
export type FmpProfile = z.infer<typeof FmpProfileSchema>;

import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
const optNum = z.number().nullish();

export const FmpEarningSchema = z
	.object({
		symbol: z.string(),
		date,
		epsActual: optNum,
		epsEstimated: optNum,
		revenueActual: optNum,
		revenueEstimated: optNum,
		time: z.string().nullish(),
		lastUpdated: z.string().nullish(),
	})
	.passthrough();
export type FmpEarning = z.infer<typeof FmpEarningSchema>;

export const FmpEstimateSchema = z
	.object({
		symbol: z.string(),
		date,
		revenueAvg: z.number(),
		revenueLow: optNum,
		revenueHigh: optNum,
		epsAvg: z.number(),
		epsLow: optNum,
		epsHigh: optNum,
		netIncomeAvg: optNum,
		ebitdaAvg: optNum,
		numAnalystsRevenue: optNum,
		numAnalystsEps: optNum,
	})
	.passthrough();
export type FmpEstimate = z.infer<typeof FmpEstimateSchema>;

export const FmpGradeSchema = z
	.object({
		symbol: z.string(),
		date,
		analystRatingsStrongBuy: z.number(),
		analystRatingsBuy: z.number(),
		analystRatingsHold: z.number(),
		analystRatingsSell: z.number(),
		analystRatingsStrongSell: z.number(),
	})
	.passthrough();
export type FmpGrade = z.infer<typeof FmpGradeSchema>;

export const FmpEconEventSchema = z
	.object({
		date: z.string(),
		event: z.string(),
		country: z.string().nullish(),
		currency: z.string().nullish(),
		impact: z.string().nullish(),
		unit: z.string().nullish(),
		previous: optNum,
		estimate: optNum,
		actual: optNum,
		change: optNum,
		changePercentage: optNum,
	})
	.passthrough();
export type FmpEconEvent = z.infer<typeof FmpEconEventSchema>;

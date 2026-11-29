import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

export const FmpAdjustedBarSchema = z
	.object({
		date,
		adjOpen: z.number(),
		adjHigh: z.number(),
		adjLow: z.number(),
		adjClose: z.number(),
		volume: z.number(),
	})
	.passthrough();
export type FmpAdjustedBar = z.infer<typeof FmpAdjustedBarSchema>;

export const FmpFullBarSchema = z
	.object({
		date,
		open: z.number(),
		high: z.number(),
		low: z.number(),
		close: z.number(),
		volume: z.number(),
	})
	.passthrough();
export type FmpFullBar = z.infer<typeof FmpFullBarSchema>;

export const FmpSplitSchema = z
	.object({
		symbol: z.string(),
		date,
		numerator: z.number(),
		denominator: z.number(),
		splitType: z.string().nullish(),
	})
	.passthrough();
export type FmpSplit = z.infer<typeof FmpSplitSchema>;

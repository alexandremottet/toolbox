import { z } from "zod";

const optStr = z.string().nullish();

export const FmpNewsSchema = z
	.object({
		symbol: optStr,
		publishedDate: z.string(),
		title: z.string(),
		url: z.string(),
		publisher: optStr,
		site: optStr,
		text: optStr,
		image: optStr,
	})
	.passthrough();
export type FmpNews = z.infer<typeof FmpNewsSchema>;

export const FmpArticleSchema = z
	.object({
		title: z.string(),
		date: z.string(),
		content: z.string(),
		tickers: z.string(),
		link: z.string(),
		image: optStr,
		author: optStr,
		site: optStr,
	})
	.passthrough();
export type FmpArticle = z.infer<typeof FmpArticleSchema>;

export const FmpPriceTargetSchema = z
	.object({
		symbol: z.string(),
		publishedDate: z.string(),
		priceTarget: z.number(),
		adjPriceTarget: z.number().nullish(),
		priceWhenPosted: z.number().nullish(),
		newsURL: optStr,
		newsTitle: optStr,
		newsPublisher: optStr,
		newsBaseURL: optStr,
		analystName: optStr,
		analystCompany: optStr,
	})
	.passthrough();
export type FmpPriceTarget = z.infer<typeof FmpPriceTargetSchema>;

import { LocalizedSchema } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { JSON_ONLY, LANGUAGE_RULES, pct } from "./common";

export interface TrendInput {
	ticker: string;
	start: string;
	end: string;
	direction: "up" | "down";
	changePct: number;
	drivers: { date: string; category: string; title: string; summary: string }[];
}

export const TrendOutputSchema = z.object({ reason: LocalizedSchema });

export const trendSystem =
	(): string => `You explain in two sentences at most why a stock was in a lasting uptrend or downtrend, using only the driver events you are given (ranked by abnormal return). Do not add causes that are not in the events.

${LANGUAGE_RULES}

Output schema: {"reason": {"en","fr"}}

Example input:
AAPL uptrend 2023-01-03 to 2023-07-31, +52.00%
- 2023-02-03 earnings: Apple beats on services, iPhone sales steady
- 2023-05-05 earnings: Apple beats and announces a $90B buyback

Example output:
{"reason":{"en":"Two quarters of better-than-expected results, led by services, and a record $90 billion buyback carried the rally.","fr":"Deux trimestres de résultats meilleurs que prévu, tirés par les services, et un programme record de rachat d’actions de 90 milliards de dollars ont porté la hausse."}}

${JSON_ONLY}`;

export const trendPrompt = (i: TrendInput): string =>
	[
		`${i.ticker} ${i.direction === "up" ? "uptrend" : "downtrend"} ${i.start} to ${i.end}, ${pct(i.changePct)}`,
		...i.drivers.map(
			(d) => `- ${d.date} ${d.category}: ${d.title}. ${d.summary}`,
		),
	].join("\n");

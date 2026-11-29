import { LocalizedSchema } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { JSON_ONLY, LANGUAGE_RULES } from "./common";

export interface SharedInput {
	group: string;
	start: string;
	end: string;
	direction: "up" | "down";
	tickers: string[];
	events: { ticker: string; date: string; category: string; title: string }[];
}

export const SharedOutputSchema = z.object({ commonReason: LocalizedSchema });

export const sharedSystem =
	(): string => `Several stocks of one group trended the same way over the same period. In one sentence, give the common reason, using only the events you are given.

${LANGUAGE_RULES}

Output schema: {"commonReason": {"en","fr"}}

Example input:
Group semis: NVDA, ASML down 2024-07-10 to 2024-08-05
- NVDA 2024-07-17 legal_regulatory: US weighs tougher curbs on chip exports to China
- ASML 2024-07-17 legal_regulatory: ASML falls on report of stricter US export rules

Example output:
{"commonReason":{"en":"Reports of tougher US export curbs on chips to China hit both stocks.","fr":"Les informations sur un durcissement des restrictions américaines à l’exportation de puces vers la Chine ont pesé sur les deux titres."}}

${JSON_ONLY}`;

export const sharedPrompt = (i: SharedInput): string =>
	[
		`Group ${i.group}: ${i.tickers.join(", ")} ${i.direction} ${i.start} to ${i.end}`,
		...i.events.map((e) => `- ${e.ticker} ${e.date} ${e.category}: ${e.title}`),
	].join("\n");

import { describe, expect, it } from "vitest";
import { fixtureJson } from "../__fixtures__/fake";
import { FmpSchemaError } from "../errors";
import {
	FmpAdjustedBarSchema,
	FmpArticleSchema,
	FmpEarningSchema,
	FmpEconEventSchema,
	FmpEstimateSchema,
	FmpFullBarSchema,
	FmpGradeSchema,
	FmpNewsSchema,
	FmpPriceTargetSchema,
	FmpProfileSchema,
	FmpSplitSchema,
	parseRows,
} from "./index";

const cases = [
	["profile-AAPL.json", FmpProfileSchema],
	["profile-ASML.json", FmpProfileSchema],
	["prices-adjusted-NVDA-2023-05.json", FmpAdjustedBarSchema],
	["prices-adjusted-AAPL-2020-11.json", FmpAdjustedBarSchema],
	["prices-full-GSPC-2023-01.json", FmpFullBarSchema],
	["splits-NVDA.json", FmpSplitSchema],
	["grades-historical-NVDA.json", FmpGradeSchema],
	["analyst-estimates-NVDA-annual.json", FmpEstimateSchema],
	["earnings-NVDA.json", FmpEarningSchema],
	["fmp-articles-recent.json", FmpArticleSchema],
	["fmp-articles-old.json", FmpArticleSchema],
	["news-stock.synthetic.json", FmpNewsSchema],
	["price-target-news.synthetic.json", FmpPriceTargetSchema],
	["economic-calendar.synthetic.json", FmpEconEventSchema],
] as const;

describe("schemas", () => {
	it.each(cases)("%s parses", (name, schema) => {
		const rows = parseRows("test", schema, fixtureJson(name));
		expect(rows.length).toBeGreaterThan(0);
	});

	it("keeps unknown fields", () => {
		const [p] = parseRows(
			"profile",
			FmpProfileSchema,
			fixtureJson("profile-AAPL.json"),
		);
		expect(p?.cusip).toBe("037833100");
	});

	it("reports the endpoint and the first bad row", () => {
		const rows = fixtureJson("prices-adjusted-NVDA-2023-05.json") as Record<
			string,
			unknown
		>[];
		const bad = rows.map((r, i) =>
			i === 2 ? { ...r, adjClose: undefined } : r,
		);
		const err = (() => {
			try {
				parseRows(
					"historical-price-eod/dividend-adjusted",
					FmpAdjustedBarSchema,
					bad,
				);
			} catch (e) {
				return e;
			}
		})();
		expect(err).toBeInstanceOf(FmpSchemaError);
		expect(err).toMatchObject({
			endpoint: "historical-price-eod/dividend-adjusted",
			index: 2,
		});
		expect((err as Error).message).toContain("adjClose");
	});
});

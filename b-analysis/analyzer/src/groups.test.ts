import type { Event, Trend } from "@toolbox/b-analysis-core";
import { createFsStore } from "@toolbox/b-analysis-store";
import { describe, expect, it } from "vitest";
import { tempDir } from "./__fixtures__/store";
import { analyzeGroups } from "./analyzeGroups";
import { createFakeLlm } from "./llm/fake";

const event = (ticker: string, id: string, date: string): Event => ({
	id,
	tickers: [ticker],
	date,
	category: "legal_regulatory",
	title: {
		en: `${ticker} hit by export curbs`,
		fr: `${ticker} pénalisé par les restrictions`,
	},
	summary: { en: "s", fr: "s" },
	reasoning: { en: "r", fr: "r" },
	sources: [],
	expectedImpact: "down",
	confidence: 0.6,
	expectations: [],
	confounded: false,
	confoundedBy: [],
});

const trend = (ticker: string, id: string, driver: string): Trend => ({
	id,
	ticker,
	start: "2024-07-10",
	end: "2024-08-05",
	direction: "down",
	changePct: -0.2,
	maxDrawdownPct: 0.03,
	drivers: [driver],
	reason: { en: "", fr: "" },
});

describe("analyzeGroups", () => {
	it("recomputes shared trends with an LLM commonReason", async () => {
		const store = createFsStore(await tempDir("groups"));
		await store.upsertGroup({
			id: "semis",
			name: { en: "Semis", fr: "Semi-conducteurs" },
			members: ["NVDA", "ASML"],
		});
		await store.upsertEvents("NVDA", [event("NVDA", "ev_n", "2024-07-17")]);
		await store.upsertEvents("ASML", [event("ASML", "ev_a", "2024-07-18")]);
		await store.replaceTrends("NVDA", [trend("NVDA", "tr_n", "ev_n")]);
		await store.replaceTrends("ASML", [trend("ASML", "tr_a", "ev_a")]);
		const llm = createFakeLlm();
		const report = await analyzeGroups(store, llm);
		expect(report).toMatchObject({ groups: 1, sharedTrends: 1, llmCalls: 1 });
		const group = await store.group("semis");
		expect(group?.sharedTrends).toHaveLength(1);
		expect(group?.sharedTrends[0]?.trendIds).toEqual(["tr_a", "tr_n"]);
		expect(group?.sharedTrends[0]?.commonReason.fr).toContain(
			"ont évolué ensemble à la baisse",
		);
		expect(llm.calls[0]?.prompt).toContain("Group semis: ASML, NVDA down");
	});
});

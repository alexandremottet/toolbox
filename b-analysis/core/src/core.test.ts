import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
	EventSchema,
	GLOSSARY,
	PredictionSchema,
	StockSchema,
	eventId,
	glossaryTerm,
	loadConfig,
	predictionId,
	sha1,
} from "./index";

const source = {
	url: "https://example.com/a",
	publisher: "Example",
	publishedAt: "2023-05-24T20:30:00Z",
	title: "NVDA guides far above estimates",
};

describe("schemas", () => {
	it("parses a stock and applies defaults", () => {
		const s = StockSchema.parse({
			ticker: "NVDA",
			fmpSymbol: "NVDA",
			name: "NVIDIA",
			exchange: "NASDAQ",
			currency: "USD",
			timezone: "America/New_York",
			benchmark: "SPY",
		});
		expect(s.groups).toEqual([]);
	});

	it("parses a full event and rejects a bad category", () => {
		const ev = {
			id: "ev_1",
			tickers: ["NVDA"],
			date: "2023-05-25",
			category: "earnings",
			title: { en: "t", fr: "t" },
			summary: { en: "s", fr: "s" },
			reasoning: { en: "r", fr: "r" },
			sources: [source],
			expectedImpact: "up",
			confidence: 0.8,
		};
		const parsed = EventSchema.parse(ev);
		expect(parsed.confounded).toBe(false);
		expect(parsed.sources[0]?.kind).toBe("other");
		expect(() => EventSchema.parse({ ...ev, category: "rumour" })).toThrow();
		expect(() => EventSchema.parse({ ...ev, date: "25/05/2023" })).toThrow();
	});

	it("parses a prediction", () => {
		const p = PredictionSchema.parse({
			id: "pr_1",
			ticker: "NVDA",
			source,
			claim: { en: "c", fr: "c" },
			quote: "q",
			direction: "up",
			horizonDays: 90,
			confidence: 0.6,
			verdict: "pending",
		});
		expect(p.verdict).toBe("pending");
		expect(() => PredictionSchema.parse({ ...p, horizonDays: 0 })).toThrow();
	});
});

describe("ids", () => {
	it("pure sha1 matches node crypto", () => {
		for (const s of ["", "abc", "é€ unicode", "x".repeat(1000)]) {
			expect(sha1(s)).toBe(createHash("sha1").update(s).digest("hex"));
		}
	});
	it("are deterministic and input-sensitive", () => {
		expect(eventId("NVDA", "2023-05-25", "earnings", "u")).toBe(
			eventId("NVDA", "2023-05-25", "earnings", "u"),
		);
		expect(eventId("NVDA", "2023-05-25", "earnings", "u")).not.toBe(
			eventId("NVDA", "2023-05-26", "earnings", "u"),
		);
		expect(predictionId("u", " Quote ")).toBe(predictionId("u", "quote"));
	});
});

describe("glossary", () => {
	it("has en and fr for every term", () => {
		for (const [id, entry] of Object.entries(GLOSSARY)) {
			expect(entry.term.en, id).not.toBe("");
			expect(entry.term.fr, id).not.toBe("");
			expect(entry.short.en, id).not.toBe("");
			expect(entry.short.fr, id).not.toBe("");
		}
	});
	it("throws on unknown term", () => {
		expect(() => glossaryTerm("nope")).toThrow();
	});
});

describe("config", () => {
	it("applies defaults", () => {
		const c = loadConfig({});
		expect(c.dictionaryPath).toBe("./data/dictionary");
		expect(c.offline).toBe(false);
		expect(c.articleBody).toBe("auto");
		expect(c.fmpDailyLimit).toBe(250);
	});
	it("fails on bad values", () => {
		expect(() => loadConfig({ BANA_LLM: "gpt" })).toThrow();
	});
});

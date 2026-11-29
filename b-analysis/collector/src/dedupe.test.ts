import { describe, expect, it } from "vitest";
import { fixtureJson } from "./__fixtures__/fake";
import { gdeltToIso } from "./dates";
import { dedupe, jaccard, normalizeTitle, titleTokens } from "./dedupe";
import { createNet } from "./net";
import { createGdeltSource } from "./sources/gdelt";
import type { RawArticle } from "./types";

type Row = { url: string; title: string; seendate: string; domain: string };

const gdeltRows = (): RawArticle[] =>
	(
		fixtureJson("gdelt-NVDA-2025-11.synthetic.json") as { articles: Row[] }
	).articles.map((r) => ({
		url: r.url,
		title: r.title,
		publisher: r.domain,
		publishedAt: gdeltToIso(r.seendate),
		kind: "gdelt",
	}));

describe("normalizeTitle", () => {
	it("drops publisher suffixes and punctuation", () => {
		expect(
			normalizeTitle(
				"Nvidia forecasts revenue above estimates, as AI demand booms | MarketScreener",
			),
		).toBe("nvidia forecasts revenue above estimates as ai demand booms");
		expect(normalizeTitle("NVIDIA beats - Reuters")).toBe("nvidia beats");
		expect(normalizeTitle("Apple’s iPhone sales (Reuters)")).toBe(
			"apple iphone sales",
		);
	});

	it("keeps a long trailing clause", () => {
		expect(
			normalizeTitle("Nvidia slides - investors fear the AI trade is over"),
		).toContain("investors fear");
	});
});

describe("dedupe", () => {
	it("groups 5 syndicated copies of a Reuters story into one, with Reuters as main", () => {
		const groups = dedupe(gdeltRows());
		expect(groups).toHaveLength(3);
		const story = groups.find((g) => g.duplicates.length > 0);
		expect(story?.main.publisher).toBe("reuters.com");
		expect(story?.duplicates).toHaveLength(4);
	});

	it("does not group copies more than 48h apart", () => {
		const [a] = gdeltRows();
		if (!a) throw new Error("fixture");
		const late = {
			...a,
			url: "https://x.example/late",
			publishedAt: "2025-11-23T00:00:00Z",
		};
		expect(dedupe([a, late])).toHaveLength(2);
	});

	it("groups the same URL across sources and prefers the more reputable kind", () => {
		const base: RawArticle = {
			url: "https://www.nvidia.com/pr/q3",
			title: "NVIDIA Announces Financial Results",
			publisher: "nvidia.com",
			publishedAt: "2025-11-19T21:30:00Z",
			kind: "gdelt",
		};
		const press: RawArticle = {
			...base,
			url: "https://nvidia.com/pr/q3/",
			kind: "fmp_press",
			publishedAt: "2025-11-19T21:35:00Z",
		};
		const [g] = dedupe([base, press]);
		expect(g?.main.kind).toBe("fmp_press");
		expect(g?.duplicates.map((d) => d.kind)).toEqual(["gdelt"]);
	});

	it("never merges SEC filings with headlines", () => {
		const filing: RawArticle = {
			url: "https://www.sec.gov/a.htm",
			title: "NVIDIA Corp 8-K: Results of Operations and Financial Condition",
			publisher: "SEC EDGAR",
			publishedAt: "2025-11-19T21:20:44Z",
			kind: "sec_filing",
		};
		expect(
			dedupe([
				filing,
				{ ...filing, url: "https://x.example/a", kind: "gdelt" },
			]),
		).toHaveLength(2);
	});

	it("computes jaccard on token sets", () => {
		expect(jaccard(titleTokens("a b c d"), titleTokens("a b c e"))).toBeCloseTo(
			3 / 5,
		);
	});
});

describe("gdelt source shape", () => {
	it("is unavailable without windows", async () => {
		const src = createGdeltSource({
			net: createNet({ cacheDir: "/nonexistent" }),
		});
		expect(await src.available({} as never)).toBe(false);
	});
});

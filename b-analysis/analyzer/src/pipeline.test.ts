import { join } from "node:path";
import type { DateWindow } from "@toolbox/b-analysis-collector";
import { reactionSession } from "@toolbox/b-analysis-quant";
import { createFsStore } from "@toolbox/b-analysis-store";
import { describe, expect, it } from "vitest";
import { AS_OF, NVDA, RANGE, URLS, nvdaBundle } from "./__fixtures__/nvda";
import { readTree, tempDir } from "./__fixtures__/store";
import { analyzeStock } from "./analyzeStock";
import { createFakeLlm } from "./llm/fake";
import type { PredictInput } from "./prompts";
import type { CollectFn } from "./types";

const NOW = new Date("2025-03-15T08:00:00Z");

const setup = async () => {
	const root = await tempDir("dict");
	const cacheDir = await tempDir("cache");
	const store = createFsStore(root);
	const llm = createFakeLlm();
	const collects: (DateWindow[] | undefined)[] = [];
	const collect: CollectFn = async (_stock, _range, windows) => {
		collects.push(windows);
		return nvdaBundle(windows);
	};
	const deps = { collect, store, llm, asOf: AS_OF, cacheDir, now: () => NOW };
	return {
		root,
		cacheDir,
		store,
		llm,
		collects,
		deps,
		run: () => analyzeStock(NVDA, RANGE, deps),
	};
};

describe("analyzeStock on the NVDA fixture", () => {
	it("runs both passes and writes the expected dictionary files", async () => {
		const s = await setup();
		const report = await s.run();

		expect(s.collects).toHaveLength(2);
		expect(s.collects[0]).toBeUndefined();
		expect(s.collects[1]).toContainEqual({
			from: "2024-11-18",
			to: "2024-11-23",
		});
		expect(report.fmpCalls).toBe(6);
		expect(report.llmCalls).toBeGreaterThan(0);
		expect(report.llmCacheHits).toBe(0);

		const tree = await readTree(s.root);
		expect(Object.keys(tree)).toEqual([
			"index.json",
			"runs.json",
			"stocks/NVDA/events/2024.json",
			"stocks/NVDA/events/2025.json",
			"stocks/NVDA/prices.json",
			"stocks/NVDA/trends.json",
			"stocks/NVDA/years.json",
		]);
		const { "stocks/NVDA/prices.json": prices, ...rest } = tree;
		expect(JSON.parse(prices as string).points.length).toBeGreaterThan(400);
		expect(
			Object.fromEntries(
				Object.entries(rest).map(([k, v]) => [k, JSON.parse(v)]),
			),
		).toMatchSnapshot();
	});

	it("explains the earnings session with the 8-K, the article and the pass-2 GDELT item", async () => {
		const s = await setup();
		await s.run();
		const [e] = await s.store.events("NVDA", {
			from: "2024-11-21",
			to: "2024-11-21",
		});
		expect(e?.category).toBe("earnings");
		expect(e?.reaction?.ret.d1).toBeGreaterThan(0.05);
		expect(e?.timestamp).toBe("2024-11-20T21:20:00Z");
		expect(e?.expectations.map((x) => x.kind)).toEqual(["eps", "revenue"]);
		expect(e?.expectations[0]?.surprisePct).toBeCloseTo(0.08, 5);
		const explain = s.llm.calls.find(
			(c) => c.task === "explain" && c.prompt.includes("session 2024-11-21"),
		);
		expect(explain?.prompt).toContain(URLS.results);
		expect(explain?.prompt).toContain(URLS.gdelt);
		expect(explain?.prompt).toContain("categoryHint: earnings");
	});

	it("creates forced events for earnings and key 8-K dates without a big move", async () => {
		const s = await setup();
		await s.run();
		const dates = (await s.store.events("NVDA")).map((e) => e.date);
		expect(dates).toEqual(
			expect.arrayContaining([
				"2024-11-21",
				"2024-12-18",
				"2025-01-27",
				"2025-02-27",
			]),
		);
		const q4 = (await s.store.events("NVDA")).find(
			(e) => e.date === "2025-02-27",
		);
		expect(q4?.category).toBe("earnings");
		expect(Math.abs(q4?.reaction?.zScore ?? 0)).toBeLessThan(2);
	});

	it("flags an event as confounded when an FOMC day is in its window", async () => {
		const s = await setup();
		await s.run();
		const cfo = (await s.store.events("NVDA")).find(
			(e) => e.date === "2024-12-18",
		);
		expect(cfo?.confounded).toBe(true);
		expect(cfo?.confoundedBy).toContain("FOMC 2024-12-18");
		const q3 = (await s.store.events("NVDA")).find(
			(e) => e.date === "2024-11-21",
		);
		expect(q3?.confounded).toBe(false);
	});

	it("never extracts a prediction from an article published after its session", async () => {
		const s = await setup();
		await s.run();
		const events = new Map(
			(await s.store.events("NVDA")).map((e) => [e.id, e]),
		);
		const predictions = await s.store.predictions("NVDA");
		expect(predictions.length).toBeGreaterThan(0);
		const days = nvdaBundle().prices.map((b) => b.date);
		for (const p of predictions) {
			const ev = p.eventId ? events.get(p.eventId) : undefined;
			expect(ev).toBeDefined();
			expect(
				reactionSession(p.source.publishedAt, "US", days) < (ev?.date ?? ""),
			).toBe(true);
		}
		const sent = s.llm.calls
			.filter((c) => c.task === "predict")
			.flatMap((c) => (c.input as PredictInput).articles.map((a) => a.url));
		expect(sent).toContain(URLS.preview);
		expect(sent).not.toContain(URLS.march);
		expect(sent).not.toContain(URLS.deepseek);
		const preview = predictions.find((p) => p.source.url === URLS.preview);
		expect(preview?.eventId).toBe(
			[...events.values()].find((e) => e.date === "2024-11-21")?.id,
		);
		expect(preview?.verdict).not.toBe("pending");
	});

	it("makes no LLM call and changes no file on a second run", async () => {
		const s = await setup();
		await s.run();
		const before = await readTree(s.root);
		const calls = s.llm.calls.length;
		const second = await s.run();
		expect(second.llmCalls).toBe(0);
		expect(second.llmCacheHits).toBeGreaterThan(0);
		expect(s.llm.calls.length).toBe(calls);
		expect(second.events).toEqual({ added: 0, updated: 0 });
		expect(second.predictions.added + second.predictions.updated).toBe(0);
		const after = await readTree(s.root);
		const { "runs.json": _a, ...b } = before;
		const { "runs.json": _b, ...a } = after;
		expect(a).toEqual(b);
		expect(JSON.parse(after["runs.json"] as string)).toHaveLength(2);
	});

	it("keeps a manual override on re-run", async () => {
		const s = await setup();
		await s.run();
		const e = (await s.store.events("NVDA")).find(
			(x) => x.date === "2024-11-21",
		);
		if (!e) throw new Error("missing event");
		const manual = {
			title: { en: "Blowout quarter", fr: "Trimestre record" },
			category: "earnings" as const,
		};
		await s.store.upsertEvents("NVDA", [{ ...e, manual }]);
		await analyzeStock(NVDA, RANGE, { ...s.deps, reanalyze: true });
		const again = (await s.store.events("NVDA")).find((x) => x.id === e.id);
		expect(again?.title).toEqual(manual.title);
		expect(again?.manual?.title).toEqual(manual.title);
		expect(
			(await s.store.events("NVDA")).filter((x) => x.date === "2024-11-21"),
		).toHaveLength(1);
	});

	it("stores LLM answers under <cacheDir>/llm", async () => {
		const s = await setup();
		await s.run();
		const files = Object.keys(await readTree(join(s.cacheDir, "llm")));
		expect(files.length).toBeGreaterThan(0);
		expect(files.every((f) => /^[0-9a-f]{40}\.json$/.test(f))).toBe(true);
	});
});

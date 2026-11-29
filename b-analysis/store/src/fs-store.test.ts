import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyManual, loc } from "@toolbox/b-analysis-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	event,
	prediction,
	prices,
	run,
	stock,
	trend,
} from "./__fixtures__/dictionary";
import { DictionaryFileError, createFsStore } from "./index";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "bana-store-"));
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

const snapshot = async (dir: string): Promise<Record<string, string>> => {
	const out: Record<string, string> = {};
	const walk = async (rel: string) => {
		for (const entry of await readdir(join(dir, rel), {
			withFileTypes: true,
		})) {
			const path = rel ? `${rel}/${entry.name}` : entry.name;
			if (entry.isDirectory()) await walk(path);
			else out[path] = await readFile(join(dir, path), "utf8");
		}
	};
	await walk("");
	return out;
};

describe("createFsStore", () => {
	it("round-trips stocks, events, predictions, trends, prices and runs", async () => {
		const store = createFsStore(root);
		const events = [event("e1", "2023-05-04"), event("e2", "2024-02-01")];
		const preds = [
			prediction("p1", "2023-12-31T23:00:00Z"),
			prediction("p2", "2024-01-10"),
		];
		await store.upsertStock(stock("AAPL"));
		await store.upsertEvents("AAPL", events);
		await store.upsertPredictions("AAPL", preds);
		await store.replaceTrends("AAPL", [
			trend("t2", "2024-01-01", "2024-03-01"),
			trend("t1", "2023-01-01", "2023-06-01"),
		]);
		await store.writePrices(prices());
		await store.appendRun(run("2024-06-01T10:00:00Z"));

		const fresh = createFsStore(root);
		expect(await fresh.stock("AAPL")).toEqual(stock("AAPL"));
		expect(await fresh.events("AAPL")).toEqual(events);
		expect(await fresh.predictions("AAPL")).toEqual(preds);
		expect((await fresh.trends("AAPL")).map((t) => t.id)).toEqual(["t1", "t2"]);
		expect((await fresh.prices("AAPL"))?.points.map((p) => p.date)).toEqual([
			"2024-01-02",
			"2024-01-03",
		]);
		expect(await fresh.runs()).toEqual([run("2024-06-01T10:00:00Z")]);
		expect(await fresh.event("e2")).toEqual(events[1]);
		expect(await fresh.event("nope")).toBeUndefined();
		expect(await fresh.group("none")).toBeUndefined();
		expect(await fresh.stock("MSFT")).toBeUndefined();
	});

	it("files events by event year and predictions by publication year", async () => {
		const store = createFsStore(root);
		await store.upsertEvents("AAPL", [
			event("e1", "2023-05-04"),
			event("e2", "2024-02-01"),
		]);
		await store.upsertPredictions("AAPL", [
			prediction("p1", "2023-12-31T23:00:00-05:00"),
		]);
		const files = await snapshot(root);
		expect(Object.keys(files).sort()).toEqual([
			"stocks/AAPL/events/2023.json",
			"stocks/AAPL/events/2024.json",
			"stocks/AAPL/years.json",
		]);
		const y2023 = JSON.parse(files["stocks/AAPL/events/2023.json"] ?? "{}");
		expect(y2023.events.map((e: { id: string }) => e.id)).toEqual(["e1"]);
		expect(y2023.predictions.map((p: { id: string }) => p.id)).toEqual(["p1"]);
	});

	it("filters by range", async () => {
		const store = createFsStore(root);
		await store.upsertEvents("AAPL", [
			event("e1", "2022-12-31"),
			event("e2", "2023-01-01"),
			event("e3", "2023-06-30"),
			event("e4", "2024-01-01"),
		]);
		await store.upsertPredictions("AAPL", [
			prediction("p1", "2023-03-01T00:00:00Z"),
			prediction("p2", "2024-03-01"),
		]);
		const ids = (
			await store.events("AAPL", { from: "2023-01-01", to: "2023-12-31" })
		).map((e) => e.id);
		expect(ids).toEqual(["e2", "e3"]);
		expect(
			(await store.events("AAPL", { from: "2023-06-30" })).map((e) => e.id),
		).toEqual(["e3", "e4"]);
		expect(
			(await store.predictions("AAPL", { to: "2023-12-31" })).map((p) => p.id),
		).toEqual(["p1"]);
	});

	it("reports nothing and leaves files byte-identical when the same data is upserted twice", async () => {
		const store = createFsStore(root);
		const events = [
			event("e2", "2024-02-01"),
			event("e1", "2023-05-04"),
			event("e3", "2023-05-04"),
		];
		const preds = [prediction("p1", "2024-01-10")];
		expect(await store.upsertEvents("AAPL", events)).toEqual({
			added: 3,
			updated: 0,
		});
		expect(await store.upsertPredictions("AAPL", preds)).toEqual({
			added: 1,
			updated: 0,
		});
		const before = await snapshot(root);
		expect(await store.upsertEvents("AAPL", [...events].reverse())).toEqual({
			added: 0,
			updated: 0,
		});
		expect(await store.upsertPredictions("AAPL", preds)).toEqual({
			added: 0,
			updated: 0,
		});
		expect(await snapshot(root)).toEqual(before);
	});

	it("writes 2-space JSON in schema key order with a trailing newline", async () => {
		const store = createFsStore(root);
		const shuffled = Object.fromEntries(
			Object.entries(stock("AAPL")).reverse(),
		) as ReturnType<typeof stock>;
		await store.upsertStock(shuffled);
		const text = await readFile(join(root, "index.json"), "utf8");
		expect(text.endsWith("}\n")).toBe(true);
		expect(text).toContain('\n  "version": 1,');
		const keys = Object.keys(JSON.parse(text).stocks[0]);
		expect(keys.slice(0, 3)).toEqual(["ticker", "fmpSymbol", "name"]);
	});

	it("counts an update and moves an event whose date changed year", async () => {
		const store = createFsStore(root);
		await store.upsertEvents("AAPL", [event("e1", "2023-05-04")]);
		expect(await store.event("e1")).toBeDefined();
		expect(
			await store.upsertEvents("AAPL", [event("e1", "2024-01-02")]),
		).toEqual({
			added: 0,
			updated: 1,
		});
		const files = await snapshot(root);
		expect(Object.keys(files).sort()).toEqual([
			"stocks/AAPL/events/2024.json",
			"stocks/AAPL/years.json",
		]);
		expect(JSON.parse(files["stocks/AAPL/years.json"] ?? "{}").years).toEqual([
			2024,
		]);
		expect((await store.event("e1"))?.date).toBe("2024-01-02");
	});

	it("keeps manual overrides across a new analysis", async () => {
		const store = createFsStore(root);
		const manual = {
			category: "scandal_governance" as const,
			title: loc("Fixed title", "Titre corrigé"),
		};
		await store.upsertEvents("AAPL", [event("e1", "2023-05-04", { manual })]);
		const reanalysed = event("e1", "2023-05-04", {
			summary: loc("New summary", "Nouveau résumé"),
			confidence: 0.9,
		});
		expect(await store.upsertEvents("AAPL", [reanalysed])).toEqual({
			added: 0,
			updated: 1,
		});
		const [stored] = await store.events("AAPL");
		expect(stored).toEqual(applyManual({ ...reanalysed, manual }));
		expect(stored?.category).toBe("scandal_governance");
		expect(stored?.title.en).toBe("Fixed title");
		expect(stored?.summary.en).toBe("New summary");
		expect(stored?.manual).toEqual(manual);
		expect(await store.upsertEvents("AAPL", [reanalysed])).toEqual({
			added: 0,
			updated: 0,
		});
	});

	it("keeps stock groups in sync with group membership", async () => {
		const store = createFsStore(root);
		await store.upsertStock(stock("AAPL", { groups: ["bogus"] }));
		await store.upsertStock(stock("MSFT"));
		expect((await store.stock("AAPL"))?.groups).toEqual([]);

		await store.upsertGroup({
			id: "big-tech",
			name: loc("Big tech"),
			members: ["MSFT", "AAPL", "AAPL"],
		});
		await store.upsertGroup({
			id: "apple",
			name: loc("Apple"),
			members: ["AAPL"],
		});
		expect((await store.stock("AAPL"))?.groups).toEqual(["apple", "big-tech"]);
		expect((await store.stock("MSFT"))?.groups).toEqual(["big-tech"]);

		const shared = {
			trendIds: ["t2", "t1"],
			start: "2024-01-01",
			end: "2024-03-01",
			direction: "up" as const,
			commonReason: loc("AI"),
			eventIds: ["e1"],
		};
		await store.setSharedTrends("big-tech", [shared]);
		await store.upsertGroup({
			id: "big-tech",
			name: loc("Big Tech", "Grandes techs"),
			members: ["MSFT", "AAPL"],
		});
		const group = await store.group("big-tech");
		expect(group?.members).toEqual(["AAPL", "MSFT"]);
		expect(group?.sharedTrends).toEqual([
			{ ...shared, trendIds: ["t1", "t2"] },
		]);
		expect(
			(await store.index()).groups.find((g) => g.id === "big-tech"),
		).toEqual({
			id: "big-tech",
			name: loc("Big Tech", "Grandes techs"),
			members: ["AAPL", "MSFT"],
		});

		await store.removeFromGroup("big-tech", "MSFT");
		expect((await store.stock("MSFT"))?.groups).toEqual([]);
		expect((await store.group("big-tech"))?.members).toEqual(["AAPL"]);

		await store.upsertStock(stock("NVDA"));
		await store.upsertGroup({
			id: "chips",
			name: loc("Chips"),
			members: ["NVDA", "TSM"],
		});
		await store.upsertStock(stock("TSM"));
		expect((await store.stock("TSM"))?.groups).toEqual(["chips"]);

		await expect(store.setSharedTrends("missing", [])).rejects.toThrow(
			"Unknown group: missing",
		);
	});

	it("round-trips signals and the methods summary, absent until written", async () => {
		const store = createFsStore(root);
		expect(await store.signals("AAPL")).toBeUndefined();
		expect(await store.methods()).toBeUndefined();
		const file = {
			ticker: "AAPL",
			generatedAt: "2026-11-19T00:00:00Z",
			asOf: "2026-11-18",
			signals: [
				{
					id: "sg_1",
					methodId: "pead" as const,
					ticker: "AAPL",
					asOf: "2024-02-02",
					start: "after" as const,
					direction: "up" as const,
					horizon: 20,
					rationale: loc("x", "x"),
					verdict: "pending" as const,
				},
			],
			newsFailures: [],
			notes: [],
		};
		await store.writeSignals(file);
		expect(await store.signals("AAPL")).toEqual(file);
		const summary = {
			generatedAt: "2026-11-19T00:00:00Z",
			asOf: "2026-11-18",
			benchmark: "SPY",
			tickers: ["AAPL"],
			horizons: [5, 20],
			stats: [],
			regime: [
				{
					from: "2024-01-02",
					to: "2024-02-01",
					regime: "normal" as const,
					d25: 1,
				},
			],
			notes: [],
		};
		await store.writeMethods(summary);
		expect(await store.methods()).toEqual(summary);
		expect(Object.keys(await snapshot(root)).sort()).toContain(
			"methods/summary.json",
		);
	});

	it("keeps the last 200 runs", async () => {
		const store = createFsStore(root);
		for (let i = 0; i < 205; i++)
			await store.appendRun(
				run(`2024-01-01T00:00:${String(i % 60).padStart(2, "0")}Z`),
			);
		const runs = await store.runs();
		expect(runs).toHaveLength(200);
	});

	it("fails with the path of a corrupt file", async () => {
		await writeFile(join(root, "index.json"), '{"version": 2}');
		const store = createFsStore(root);
		await expect(store.index()).rejects.toBeInstanceOf(DictionaryFileError);
		await expect(store.index()).rejects.toThrow("index.json");
		await writeFile(join(root, "index.json"), "not json");
		await expect(store.index()).rejects.toThrow(
			"Invalid dictionary file index.json",
		);
	});

	it("rejects tickers that would escape the dictionary folder", async () => {
		const store = createFsStore(root);
		await expect(store.trends("../x")).rejects.toThrow("Invalid ticker");
	});

	it("leaves no temp files behind", async () => {
		const store = createFsStore(root);
		await store.upsertStock(stock("AAPL"));
		await store.upsertEvents("AAPL", [event("e1", "2023-05-04")]);
		expect(
			Object.keys(await snapshot(root)).some((p) => p.endsWith(".tmp")),
		).toBe(false);
	});
});

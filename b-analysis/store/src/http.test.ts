import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loc } from "@toolbox/b-analysis-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	event,
	prediction,
	prices,
	run,
	stock,
	trend,
} from "./__fixtures__/dictionary";
import { createHttpReader } from "./http";
import { createFsStore } from "./index";

let root: string;
const requested: string[] = [];

const fakeFetch = (async (input: string | URL | Request) => {
	const url = String(input);
	requested.push(url);
	const path = url.replace("https://dict.example/data/", "");
	try {
		return new Response(await readFile(join(root, path), "utf8"), {
			status: 200,
		});
	} catch {
		return new Response("not found", { status: 404 });
	}
}) as typeof fetch;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "bana-http-"));
	requested.length = 0;
	const store = createFsStore(root);
	await store.upsertStock(stock("AAPL"));
	await store.upsertEvents("AAPL", [
		event("e1", "2023-05-04"),
		event("e2", "2024-02-01"),
	]);
	await store.upsertPredictions("AAPL", [
		prediction("p1", "2024-01-10T09:00:00Z"),
	]);
	await store.replaceTrends("AAPL", [trend("t1", "2023-01-01", "2023-06-01")]);
	await store.upsertGroup({
		id: "big-tech",
		name: loc("Big tech"),
		members: ["AAPL"],
	});
	await store.writePrices(prices());
	await store.appendRun(run("2024-06-01T10:00:00Z"));
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

describe("createHttpReader", () => {
	it("reads the same dictionary as the fs store", async () => {
		const fs = createFsStore(root);
		const http = createHttpReader("https://dict.example/data/", fakeFetch);
		expect(await http.index()).toEqual(await fs.index());
		expect(await http.stock("AAPL")).toEqual(await fs.stock("AAPL"));
		expect(await http.events("AAPL")).toEqual(await fs.events("AAPL"));
		expect(await http.events("AAPL", { from: "2024-01-01" })).toEqual(
			await fs.events("AAPL", { from: "2024-01-01" }),
		);
		expect(await http.predictions("AAPL")).toEqual(
			await fs.predictions("AAPL"),
		);
		expect(await http.trends("AAPL")).toEqual(await fs.trends("AAPL"));
		expect(await http.group("big-tech")).toEqual(await fs.group("big-tech"));
		expect(await http.prices("AAPL")).toEqual(await fs.prices("AAPL"));
		expect(await http.runs()).toEqual(await fs.runs());
		expect(await http.event("e2")).toEqual(await fs.event("e2"));
		expect(
			requested.every(
				(u) =>
					u.startsWith("https://dict.example/data/") && !u.includes("//data//"),
			),
		).toBe(true);
	});

	it("treats 404 as missing and only fetches the years in range", async () => {
		const http = createHttpReader("https://dict.example/data", fakeFetch);
		expect(await http.trends("MSFT")).toEqual([]);
		expect(await http.group("nope")).toBeUndefined();
		requested.length = 0;
		await http.events("AAPL", { from: "2024-01-01" });
		expect(requested).toEqual([
			"https://dict.example/data/stocks/AAPL/years.json",
			"https://dict.example/data/stocks/AAPL/events/2024.json",
		]);
	});

	it("throws on other HTTP errors", async () => {
		const failing = (async () =>
			new Response("boom", { status: 500 })) as typeof fetch;
		await expect(
			createHttpReader("https://x", failing).index(),
		).rejects.toThrow("HTTP 500");
	});
});

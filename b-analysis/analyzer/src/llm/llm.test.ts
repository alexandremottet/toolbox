import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
	type CliRunner,
	createClaudeCliLlm,
	parseCliEnvelope,
} from "./claudeCli";
import { createFakeLlm } from "./fake";
import { extractJson } from "./json";
import { createLlmSession } from "./session";
import { LlmOutputError } from "./types";

const Schema = z.object({ answer: z.string(), n: z.number() });
const req = { system: "Be terse.", prompt: "Say hi.", schema: Schema };

const envelope = (result: string, extra: Record<string, unknown> = {}) =>
	JSON.stringify({
		type: "result",
		subtype: "success",
		is_error: false,
		result,
		...extra,
	});

describe("extractJson", () => {
	it("finds the first object behind prose and code fences", () => {
		expect(
			extractJson(
				'Sure!\n```json\n{"a": "x}", "b": [1, 2]}\n```\nDone {"c": 1}',
			),
		).toEqual({
			a: "x}",
			b: [1, 2],
		});
	});
	it("finds an array", () => {
		expect(extractJson('Here: [{"a": 1}]')).toEqual([{ a: 1 }]);
	});
	it("throws when there is none", () => {
		expect(() => extractJson("nothing here")).toThrow(LlmOutputError);
	});
});

describe("schema repair", () => {
	it("retries once with the error when the first answer is invalid JSON", async () => {
		const llm = createFakeLlm((_r, call) =>
			call === 0 ? "I cannot answer in JSON, sorry" : { answer: "hi", n: 1 },
		);
		await expect(llm.complete(req)).resolves.toEqual({ answer: "hi", n: 1 });
		expect(llm.calls).toHaveLength(2);
		expect(llm.calls[1]?.prompt).toContain("Say hi.");
		expect(llm.calls[1]?.prompt).toContain("could not be used: no JSON object");
	});

	it("appends the zod error and gives up after one repair", async () => {
		const llm = createFakeLlm(() => ({ answer: 3 }));
		await expect(llm.complete(req)).rejects.toThrow(
			/invalid answer after one repair/,
		);
		expect(llm.calls).toHaveLength(2);
		expect(llm.calls[1]?.prompt).toMatch(/answer: Expected string/);
	});
});

describe("createClaudeCliLlm", () => {
	it("runs claude -p with the prompt on stdin and parses the envelope", async () => {
		const seen: {
			bin: string;
			args: string[];
			input: string;
			timeoutMs: number;
		}[] = [];
		const run: CliRunner = async (bin, args, opts) => {
			seen.push({ bin, args, ...opts });
			return {
				stdout: envelope(
					'Here you go:\n```json\n{"answer": "hi", "n": 2}\n```',
				),
			};
		};
		const llm = createClaudeCliLlm({ run, model: "haiku" });
		await expect(llm.complete(req)).resolves.toEqual({ answer: "hi", n: 2 });
		expect(llm.name).toBe("claude-cli:haiku");
		expect(seen[0]?.bin).toBe("claude");
		expect(seen[0]?.args).toEqual([
			"-p",
			"--output-format",
			"json",
			"--model",
			"haiku",
		]);
		expect(seen[0]?.input).toContain("Be terse.");
		expect(seen[0]?.input).toContain("Say hi.");
		expect(seen[0]?.timeoutMs).toBe(180_000);
	});

	it("repairs through the CLI when the first result fails validation", async () => {
		const answers = [
			envelope('{"answer": "hi"}'),
			envelope('{"answer": "hi", "n": 3}'),
		];
		const inputs: string[] = [];
		const run: CliRunner = async (_b, _a, opts) => {
			inputs.push(opts.input);
			return { stdout: answers.shift() ?? "" };
		};
		await expect(createClaudeCliLlm({ run }).complete(req)).resolves.toEqual({
			answer: "hi",
			n: 3,
		});
		expect(inputs[1]).toContain("n: Required");
	});

	it("surfaces CLI errors", () => {
		expect(() =>
			parseCliEnvelope(
				envelope("rate limited", { is_error: true, subtype: "error" }),
			),
		).toThrow(/claude CLI error/);
		expect(() => parseCliEnvelope("not json")).toThrow(/did not print JSON/);
	});

	it("limits concurrency to 2 by default", async () => {
		let active = 0;
		let peak = 0;
		const run: CliRunner = async () => {
			active++;
			peak = Math.max(peak, active);
			await new Promise((r) => setTimeout(r, 5));
			active--;
			return { stdout: envelope('{"answer": "x", "n": 1}') };
		};
		const llm = createClaudeCliLlm({ run });
		await Promise.all(Array.from({ length: 6 }, () => llm.complete(req)));
		expect(peak).toBe(2);
	});
});

describe("createLlmSession", () => {
	it("caches answers by prompt and counts calls and hits", async () => {
		const cacheDir = await mkdtemp(join(tmpdir(), "bana-llm-"));
		const llm = createFakeLlm(() => ({ answer: "cached", n: 1 }));
		const a = createLlmSession(llm, { cacheDir });
		await a.run(req);
		await a.run(req);
		expect(a.stats).toEqual({ calls: 1, cacheHits: 1 });
		const b = createLlmSession(llm, { cacheDir });
		const r = await b.run(req);
		expect(r.value).toEqual({ answer: "cached", n: 1 });
		expect(r.meta.model).toBe("fake");
		expect(b.stats).toEqual({ calls: 0, cacheHits: 1 });
		const c = createLlmSession(llm, { cacheDir, reanalyze: true });
		await c.run(req);
		expect(c.stats.calls).toBe(1);
		expect(llm.calls).toHaveLength(2);
	});
});

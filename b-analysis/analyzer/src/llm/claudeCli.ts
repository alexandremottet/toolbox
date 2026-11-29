import { execa } from "execa";
import { z } from "zod";
import { completeWithRepair } from "./json";
import { createLimiter } from "./limit";
import { type Llm, LlmOutputError } from "./types";

export type CliRunner = (
	bin: string,
	args: string[],
	opts: { input: string; timeoutMs: number },
) => Promise<{ stdout: string }>;

export interface ClaudeCliOptions {
	bin?: string;
	model?: string;
	concurrency?: number;
	timeoutMs?: number;
	/** Replaces execa, for tests. */
	run?: CliRunner;
}

const EnvelopeSchema = z.object({
	result: z.string().optional(),
	is_error: z.boolean().optional(),
	subtype: z.string().optional(),
});

const execaRunner: CliRunner = async (bin, args, opts) => {
	const r = await execa(bin, args, {
		input: opts.input,
		timeout: opts.timeoutMs,
	});
	return { stdout: r.stdout };
};

export const parseCliEnvelope = (stdout: string): string => {
	let json: unknown;
	try {
		json = JSON.parse(stdout);
	} catch {
		throw new LlmOutputError(
			`claude CLI did not print JSON: ${stdout.slice(0, 200)}`,
		);
	}
	const env = EnvelopeSchema.parse(json);
	if (env.is_error || env.result === undefined) {
		throw new LlmOutputError(
			`claude CLI error (${env.subtype ?? "unknown"}): ${(env.result ?? "").slice(0, 200)}`,
		);
	}
	return env.result;
};

/** `claude -p --output-format json`, prompt on stdin. The system prompt is sent first on stdin. */
export const createClaudeCliLlm = (opts: ClaudeCliOptions = {}): Llm => {
	const bin = opts.bin ?? "claude";
	const run = opts.run ?? execaRunner;
	const timeoutMs = opts.timeoutMs ?? 180_000;
	const limit = createLimiter(opts.concurrency ?? 2);
	const args = [
		"-p",
		"--output-format",
		"json",
		...(opts.model ? ["--model", opts.model] : []),
	];
	return {
		name: opts.model ? `claude-cli:${opts.model}` : "claude-cli",
		complete: (req) =>
			completeWithRepair(
				(prompt) =>
					limit(async () => {
						const input = `${req.system}\n\n---\n\n${prompt}`;
						const { stdout } = await run(bin, args, { input, timeoutMs });
						return parseCliEnvelope(stdout);
					}),
				req,
			),
	};
};

import Anthropic from "@anthropic-ai/sdk";
import { completeWithRepair } from "./json";
import { createLimiter } from "./limit";
import type { Llm } from "./types";

export interface AnthropicApiOptions {
	apiKey: string;
	model?: string;
	concurrency?: number;
}

export const createAnthropicApiLlm = (opts: AnthropicApiOptions): Llm => {
	const client = new Anthropic({ apiKey: opts.apiKey });
	const model = opts.model ?? "claude-haiku-5-5";
	const limit = createLimiter(opts.concurrency ?? 4);
	return {
		name: `anthropic-api:${model}`,
		complete: (req) =>
			completeWithRepair(
				(prompt) =>
					limit(async () => {
						const res = await client.messages.create({
							model,
							max_tokens: req.maxTokens ?? 4096,
							system: req.system,
							messages: [{ role: "user", content: prompt }],
						});
						return res.content
							.map((b) => (b.type === "text" ? b.text : ""))
							.join("");
					}),
				req,
			),
	};
};

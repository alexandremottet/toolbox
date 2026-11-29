import type { Config } from "@toolbox/b-analysis-core";
import { createAnthropicApiLlm } from "./anthropicApi";
import { createClaudeCliLlm } from "./claudeCli";
import { createFakeLlm } from "./fake";
import type { Llm } from "./types";

/** The adapter selected by `BANA_LLM` (claude-cli by default). */
export const createLlm = (
	config: Pick<Config, "llm" | "anthropicApiKey">,
	model?: string,
): Llm => {
	if (config.llm === "fake") return createFakeLlm();
	if (config.llm === "anthropic-api") {
		if (!config.anthropicApiKey)
			throw new Error("BANA_LLM=anthropic-api needs ANTHROPIC_API_KEY");
		return createAnthropicApiLlm({
			apiKey: config.anthropicApiKey,
			...(model ? { model } : {}),
		});
	}
	return createClaudeCliLlm(model ? { model } : {});
};

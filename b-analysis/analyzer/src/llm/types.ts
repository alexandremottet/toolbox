import type { z } from "zod";

export type LlmTask = "explain" | "predict" | "trend" | "shared";

export interface LlmRequest<T> {
	system: string;
	prompt: string;
	schema: z.ZodType<T, z.ZodTypeDef, unknown>;
	maxTokens?: number;
	/** Structured prompt input; real adapters ignore it, the fake LLM builds its answer from it. */
	task?: LlmTask;
	input?: unknown;
}

export interface Llm {
	name: string;
	complete<T>(req: LlmRequest<T>): Promise<T>;
}

export class LlmOutputError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "LlmOutputError";
	}
}

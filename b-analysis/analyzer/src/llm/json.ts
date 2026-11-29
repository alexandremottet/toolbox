import type { z } from "zod";
import { LlmOutputError, type LlmRequest } from "./types";

const closing: Record<string, string> = { "{": "}", "[": "]" };

/** The first balanced JSON object or array in a model answer (prose and code fences around it are ignored). */
export const extractJson = (text: string): unknown => {
	for (let start = 0; start < text.length; start++) {
		const open = text[start] as string;
		if (!(open in closing)) continue;
		const stack: string[] = [];
		let inString = false;
		let escaped = false;
		for (let i = start; i < text.length; i++) {
			const c = text[i] as string;
			if (inString) {
				if (escaped) escaped = false;
				else if (c === "\\") escaped = true;
				else if (c === '"') inString = false;
				continue;
			}
			if (c === '"') inString = true;
			else if (c in closing) stack.push(closing[c] as string);
			else if (c === "}" || c === "]") {
				if (stack.pop() !== c) break;
				if (stack.length === 0) {
					try {
						return JSON.parse(text.slice(start, i + 1));
					} catch {
						break;
					}
				}
			}
		}
	}
	throw new LlmOutputError("no JSON object or array found in the answer");
};

export const formatZodError = (error: z.ZodError): string =>
	error.issues
		.slice(0, 10)
		.map((i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`)
		.join("; ");

const parseAnswer = <T>(
	text: string,
	schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): { ok: true; value: T } | { ok: false; error: string } => {
	let json: unknown;
	try {
		json = extractJson(text);
	} catch (e) {
		return { ok: false, error: e instanceof Error ? e.message : String(e) };
	}
	const parsed = schema.safeParse(json);
	return parsed.success
		? { ok: true, value: parsed.data }
		: { ok: false, error: formatZodError(parsed.error) };
};

export const repairPrompt = (prompt: string, error: string): string =>
	`${prompt}\n\nYour previous answer could not be used: ${error}\nReply again with only the corrected JSON, nothing else.`;

/** Asks once, validates, and asks once more with the validation error appended. */
export const completeWithRepair = async <T>(
	generate: (prompt: string) => Promise<string>,
	req: LlmRequest<T>,
): Promise<T> => {
	const first = parseAnswer(await generate(req.prompt), req.schema);
	if (first.ok) return first.value;
	const second = parseAnswer(
		await generate(repairPrompt(req.prompt, first.error)),
		req.schema,
	);
	if (second.ok) return second.value;
	throw new LlmOutputError(`invalid answer after one repair: ${second.error}`);
};

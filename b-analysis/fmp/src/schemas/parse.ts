import type { z } from "zod";
import { FmpSchemaError } from "../errors";

export const parseRows = <T extends z.ZodTypeAny>(
	endpoint: string,
	schema: T,
	data: unknown,
): z.infer<T>[] => {
	if (!Array.isArray(data))
		throw new FmpSchemaError(endpoint, "expected an array");
	return data.map((row, index) => {
		const parsed = schema.safeParse(row);
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			throw new FmpSchemaError(
				endpoint,
				issue ? `${issue.path.join(".")}: ${issue.message}` : "invalid row",
				row,
				index,
			);
		}
		return parsed.data;
	});
};

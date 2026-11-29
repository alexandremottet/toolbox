import { join } from "node:path";
import { z } from "zod";
import { isoDate } from "./dates";
import { FmpBudgetError } from "./errors";
import { readJson, writeJsonAtomic } from "./fs";

export type FmpBudget = { date: string; calls: number; limit: number };

const BudgetFileSchema = z.object({
	date: z.string(),
	calls: z.number().int().nonnegative(),
});

export const createBudget = (root: string, limit: number, now: () => Date) => {
	const path = join(root, "_budget.json");
	let state: { date: string; calls: number } | undefined;
	let loading: Promise<void> | undefined;
	let saving: Promise<void> = Promise.resolve();

	const load = async (): Promise<{ date: string; calls: number }> => {
		if (!state) {
			loading ??= readJson(path).then((raw) => {
				const parsed = BudgetFileSchema.safeParse(raw);
				state ??= parsed.success
					? parsed.data
					: { date: isoDate(now()), calls: 0 };
			});
			await loading;
		}
		const today = isoDate(now());
		if (!state || state.date !== today) state = { date: today, calls: 0 };
		return state;
	};

	const spend = async (endpoint: string): Promise<void> => {
		const s = await load();
		if (s.calls >= limit) throw new FmpBudgetError(endpoint, s.calls, limit);
		s.calls += 1;
		const snapshot = { ...s };
		saving = saving.then(() => writeJsonAtomic(path, snapshot));
		await saving;
	};

	const get = async (): Promise<FmpBudget> => {
		const s = await load();
		return { date: s.date, calls: s.calls, limit };
	};

	return { spend, get };
};
export type Budget = ReturnType<typeof createBudget>;

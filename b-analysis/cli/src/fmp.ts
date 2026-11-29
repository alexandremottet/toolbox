import {
	FmpAuthError,
	FmpBudgetError,
	type FmpClient,
	type FmpError,
} from "@toolbox/b-analysis-fmp";

export type FmpUsage = {
	/** client method calls (network or cache) */
	requests: number;
	/** first error that should stop the run (budget, key) */
	fatal?: FmpError;
};

export type CountedFmp = { client: FmpClient; usage: FmpUsage };

const isFatal = (e: unknown): e is FmpError =>
	e instanceof FmpBudgetError || e instanceof FmpAuthError;

/**
 * The collector turns every fetch error into a warning; this wrapper remembers the ones that
 * must stop the run (daily budget, bad key) and counts requests for the report.
 */
export const countFmp = (inner: FmpClient): CountedFmp => {
	const usage: FmpUsage = { requests: 0 };
	const client = {} as Record<string, unknown>;
	for (const [key, value] of Object.entries(inner)) {
		if (typeof value !== "function") continue;
		const fn = value as (...args: unknown[]) => Promise<unknown>;
		client[key] = async (...args: unknown[]) => {
			if (key !== "budget") usage.requests++;
			try {
				return await fn(...args);
			} catch (e) {
				if (isFatal(e)) usage.fatal ??= e;
				throw e;
			}
		};
	}
	return { client: client as unknown as FmpClient, usage };
};

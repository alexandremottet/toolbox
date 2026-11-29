import pLimit from "p-limit";

export type Clock = { now: () => Date; sleep: (ms: number) => Promise<void> };

export type Gate = <T>(fn: () => Promise<T>) => Promise<T>;

export const createGate = (
	concurrency: number,
	intervalMs: number,
	clock: Clock,
): Gate => {
	const limit = pLimit(concurrency);
	let next = 0;
	return (fn) =>
		limit(async () => {
			const t = clock.now().getTime();
			const at = Math.max(t, next);
			next = at + intervalMs;
			if (at > t) await clock.sleep(at - t);
			return fn();
		});
};

export const createHostGates = (
	concurrency: number,
	intervalMs: number,
	clock: Clock,
) => {
	const gates = new Map<string, Gate>();
	return (host: string): Gate => {
		let g = gates.get(host);
		if (!g) {
			g = createGate(concurrency, intervalMs, clock);
			gates.set(host, g);
		}
		return g;
	};
};

export type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

export const createLimiter = (concurrency: number): Limiter => {
	const max = Math.max(1, Math.floor(concurrency));
	let active = 0;
	const queue: (() => void)[] = [];
	const next = () => {
		active--;
		queue.shift()?.();
	};
	return async (fn) => {
		if (active >= max)
			await new Promise<void>((resolve) => queue.push(resolve));
		active++;
		try {
			return await fn();
		} finally {
			next();
		}
	};
};

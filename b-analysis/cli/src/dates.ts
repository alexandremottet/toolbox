const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

const parts = (date: string): [number, number, number] =>
	date.split("-").map(Number) as [number, number, number];

export const addDays = (date: string, days: number): string => {
	const [y, m, d] = parts(date);
	return isoDay(new Date(Date.UTC(y, m - 1, d + days)));
};

export const yearsBefore = (date: string, years: number): string => {
	const [y, m, d] = parts(date);
	const day = m === 2 && d === 29 ? 28 : d;
	return isoDay(new Date(Date.UTC(y - years, m - 1, day)));
};

export const assertDay = (value: string, name: string): string => {
	if (!ISO.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)))
		throw new UsageError(`${name} must be a date YYYY-MM-DD, got "${value}"`);
	return value;
};

/** "180d" → 180 */
export const parseDays = (value: string): number => {
	const m = /^(\d+)d?$/.exec(value.trim());
	if (!m?.[1])
		throw new UsageError(`expected a number of days like 180d, got "${value}"`);
	return Number(m[1]);
};

export class UsageError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "UsageError";
	}
}

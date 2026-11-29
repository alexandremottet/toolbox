export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

export const yearOf = (date: string): number => Number(date.slice(0, 4));

export const yearsBetween = (from: string, to: string): number[] => {
	const years: number[] = [];
	for (let y = yearOf(from); y <= yearOf(to); y++) years.push(y);
	return years;
};

export const yearKey = (year: number): string => `${year}-01-01_${year}-12-31`;

export const inRange = (date: string, from: string, to: string): boolean => {
	const day = date.slice(0, 10);
	return day >= from && day <= to;
};

export const assertIsoDate = (value: string, name: string): void => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
		throw new TypeError(`${name} must be YYYY-MM-DD, got ${value}`);
};

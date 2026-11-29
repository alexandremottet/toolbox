import type { PricesFile } from "@toolbox/b-analysis-core";

const HOLIDAYS_2023 = new Set([
	"2023-01-02",
	"2023-01-16",
	"2023-02-20",
	"2023-04-07",
	"2023-05-29",
	"2023-06-19",
	"2023-07-04",
	"2023-09-04",
	"2023-11-23",
	"2023-12-25",
]);

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const tradingDays = (): string[] => {
	const out: string[] = [];
	for (
		let ms = Date.UTC(2023, 0, 3);
		ms <= Date.UTC(2023, 11, 29);
		ms += 86_400_000
	) {
		const day = new Date(ms).getUTCDay();
		const d = iso(ms);
		if (day !== 0 && day !== 6 && !HOLIDAYS_2023.has(d)) out.push(d);
	}
	return out;
};

export type Anchor = [date: string, close: number];

const seeded = (seed: number) => {
	let n = seed;
	return () => {
		const x = Math.sin(n++) * 10_000;
		return x - Math.floor(x);
	};
};

// Eased path through real-ish closes, plus tapered noise so anchor days stay exact.
export const interpolate = (
	days: string[],
	anchors: Anchor[],
	wiggle: number,
	seed: number,
): number[] => {
	const first = anchors[0];
	if (!first) return days.map(() => 0);
	const rnd = seeded(seed);
	let noise = 0;
	return days.map((d) => {
		const nextIdx = anchors.findIndex(([ad]) => ad >= d);
		const next =
			anchors[nextIdx === -1 ? anchors.length - 1 : nextIdx] ?? first;
		const prev = anchors[Math.max(0, nextIdx - 1)] ?? next;
		if (next[0] === d || nextIdx <= 0) return next[1];
		const span = days.indexOf(next[0]) - days.indexOf(prev[0]);
		const k = (days.indexOf(d) - days.indexOf(prev[0])) / span;
		const eased = (1 - Math.cos(Math.PI * k)) / 2;
		noise = noise * 0.6 + (rnd() - 0.5) * wiggle;
		const taper = Math.sin(Math.PI * k);
		return prev[1] + (next[1] - prev[1]) * eased + noise * taper * prev[1];
	});
};

export const SPY: Anchor[] = [
	["2023-01-03", 380.82],
	["2023-02-02", 416.78],
	["2023-02-03", 412.35],
	["2023-03-13", 385.36],
	["2023-05-04", 405.13],
	["2023-05-05", 412.63],
	["2023-05-24", 411.09],
	["2023-05-25", 414.09],
	["2023-06-05", 427.1],
	["2023-07-31", 457.79],
	["2023-08-04", 446.81],
	["2023-08-24", 436.89],
	["2023-09-06", 444.85],
	["2023-09-07", 444.85],
	["2023-09-29", 427.48],
	["2023-10-17", 436.04],
	["2023-10-27", 410.68],
	["2023-11-30", 456.4],
	["2023-12-29", 475.31],
];

export const NVDA: Anchor[] = [
	["2023-01-03", 143.15],
	["2023-02-01", 209.43],
	["2023-03-31", 277.77],
	["2023-05-24", 305.38],
	["2023-05-25", 379.8],
	["2023-05-26", 389.46],
	["2023-05-30", 401.11],
	["2023-06-30", 423.02],
	["2023-07-31", 467.29],
	["2023-08-23", 471.16],
	["2023-08-24", 471.63],
	["2023-08-31", 493.55],
	["2023-09-29", 434.99],
	["2023-10-16", 460.95],
	["2023-10-17", 439.38],
	["2023-10-26", 403.26],
	["2023-11-20", 504.09],
	["2023-11-21", 499.44],
	["2023-11-22", 487.16],
	["2023-11-30", 467.7],
	["2023-12-29", 495.22],
];

export const AAPL: Anchor[] = [
	["2023-01-03", 125.07],
	["2023-02-02", 150.82],
	["2023-02-03", 154.5],
	["2023-03-31", 164.9],
	["2023-05-04", 165.79],
	["2023-05-05", 173.57],
	["2023-06-02", 180.95],
	["2023-06-05", 179.58],
	["2023-07-31", 196.45],
	["2023-08-03", 191.17],
	["2023-08-04", 181.99],
	["2023-08-11", 177.79],
	["2023-09-05", 189.7],
	["2023-09-06", 182.91],
	["2023-09-07", 177.56],
	["2023-09-11", 179.36],
	["2023-09-12", 176.3],
	["2023-10-26", 166.89],
	["2023-11-02", 177.57],
	["2023-11-03", 176.65],
	["2023-12-14", 198.11],
	["2023-12-29", 192.53],
];

export const ASML: Anchor[] = [
	["2023-01-03", 546.0],
	["2023-01-24", 657.0],
	["2023-01-25", 662.5],
	["2023-03-07", 640.0],
	["2023-03-08", 628.5],
	["2023-04-18", 673.0],
	["2023-04-19", 656.8],
	["2023-07-18", 735.6],
	["2023-07-19", 709.8],
	["2023-07-26", 690.2],
	["2023-08-31", 662.2],
	["2023-10-16", 640.0],
	["2023-10-17", 615.3],
	["2023-10-18", 606.1],
	["2023-10-31", 598.6],
	["2023-11-30", 680.9],
	["2023-12-29", 756.9],
];

const round = (n: number) => Math.round(n * 100) / 100;

export type Series = {
	dates: string[];
	close: number[];
	volume: number[];
	bench: number[];
};

export const buildSeries = (
	anchors: Anchor[],
	wiggle: number,
	seed: number,
	baseVolume: number,
	spikes: Record<string, number>,
): Series => {
	const dates = tradingDays();
	const close = interpolate(dates, anchors, wiggle, seed).map(round);
	const bench = interpolate(dates, SPY, 0.006, 11).map(round);
	const volume = dates.map((d, i) =>
		Math.round(baseVolume * (spikes[d] ?? 0.8 + ((i * 37 + seed) % 11) / 20)),
	);
	return { dates, close, volume, bench };
};

export const toPricesFile = (ticker: string, s: Series): PricesFile => ({
	ticker,
	benchmark: "SPY",
	currency: "USD",
	points: s.dates.map((date, i) => ({
		date,
		close: s.close[i] ?? 0,
		volume: s.volume[i] ?? 0,
		benchmark: s.bench[i] ?? 0,
	})),
});

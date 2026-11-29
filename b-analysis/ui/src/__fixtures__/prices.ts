import type { PriceBar, PricesFile } from "@toolbox/b-analysis-core";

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

export const tradingDays2023 = (): string[] => {
	const out: string[] = [];
	for (
		let ms = Date.UTC(2023, 0, 1);
		ms <= Date.UTC(2023, 11, 31);
		ms += 86_400_000
	) {
		const day = new Date(ms).getUTCDay();
		const d = iso(ms);
		if (day !== 0 && day !== 6 && !HOLIDAYS_2023.has(d)) out.push(d);
	}
	return out;
};

type Anchor = [date: string, close: number];

const seeded = (seed: number) => {
	let n = seed;
	return () => {
		const x = Math.sin(n++) * 10_000;
		return x - Math.floor(x);
	};
};

const interpolate = (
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

const NVDA_ANCHORS: Anchor[] = [
	["2023-01-03", 143.15],
	["2023-02-01", 209.43],
	["2023-03-31", 277.77],
	["2023-05-24", 305.38],
	["2023-05-25", 379.8],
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
	["2023-11-30", 467.7],
	["2023-12-29", 495.22],
];

const SPX_ANCHORS: Anchor[] = [
	["2023-01-03", 3824.14],
	["2023-02-02", 4179.76],
	["2023-03-13", 3855.76],
	["2023-05-24", 4115.24],
	["2023-05-25", 4151.28],
	["2023-07-31", 4588.96],
	["2023-08-24", 4376.31],
	["2023-09-29", 4288.05],
	["2023-10-17", 4373.2],
	["2023-10-27", 4117.37],
	["2023-11-30", 4567.8],
	["2023-12-29", 4769.83],
];

const ASML_ANCHORS: Anchor[] = [
	["2023-01-03", 541.8],
	["2023-03-31", 680.7],
	["2023-05-24", 680.1],
	["2023-05-25", 720.4],
	["2023-07-31", 716.4],
	["2023-08-31", 662.2],
	["2023-10-17", 615.3],
	["2023-10-31", 598.6],
	["2023-11-30", 680.9],
	["2023-12-29", 756.9],
];

const days = tradingDays2023();
const nvda = interpolate(days, NVDA_ANCHORS, 0.018, 7);
const spx = interpolate(days, SPX_ANCHORS, 0.006, 11);
const asml = interpolate(days, ASML_ANCHORS, 0.014, 23);

const SPIKES: Record<string, number> = {
	"2023-05-25": 3.4,
	"2023-05-30": 2.1,
	"2023-08-24": 2.2,
	"2023-10-17": 1.8,
	"2023-11-22": 1.9,
};

const round = (n: number) => Math.round(n * 100) / 100;

export const nvdaPrices: PricesFile = {
	ticker: "NVDA",
	benchmark: "^GSPC",
	currency: "USD",
	points: days.map((date, i) => ({
		date,
		close: round(nvda[i] ?? 0),
		volume: Math.round(
			48_000_000 * (SPIKES[date] ?? 0.8 + ((i * 37) % 11) / 20),
		),
		benchmark: round(spx[i] ?? 0),
	})),
};

export const asmlPrices: PricesFile = {
	ticker: "ASML",
	benchmark: "^GSPC",
	currency: "USD",
	points: days.map((date, i) => ({
		date,
		close: round(asml[i] ?? 0),
		volume: Math.round(1_200_000 * (0.8 + ((i * 29) % 13) / 20)),
		benchmark: round(spx[i] ?? 0),
	})),
};

export const nvdaBars: PriceBar[] = nvdaPrices.points.map((p, i, all) => {
	const open = i === 0 ? p.close : (all[i - 1]?.close ?? p.close);
	const spread = Math.abs(p.close - open) * 0.4 + p.close * 0.008;
	return {
		date: p.date,
		open,
		high: round(Math.max(open, p.close) + spread),
		low: round(Math.min(open, p.close) - spread),
		close: p.close,
		adjClose: p.close,
		volume: p.volume,
	};
});

export const weekly = (points: { close: number }[]): number[] =>
	points.filter((_, i) => i % 5 === 0).map((p) => p.close);

import type { Time } from "lightweight-charts";

const FALLBACK: Record<string, string> = {
	fg: "17 17 19",
	muted: "113 113 122",
	line: "228 228 231",
	accent: "234 88 12",
	up: "22 163 74",
	down: "220 38 38",
};

export const themeColor = (
	el: Element | null,
	name: string,
	alpha = 1,
): string => {
	const raw = el
		? getComputedStyle(el).getPropertyValue(`--bana-${name}`).trim()
		: "";
	const parts = (raw || FALLBACK[name] || "0 0 0").split(/[\s,]+/).map(Number);
	const [r = 0, g = 0, b = 0] = parts;
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const SERIES_PALETTE = [
	"#ea580c",
	"#2563eb",
	"#7c3aed",
	"#0d9488",
	"#db2777",
	"#ca8a04",
];

type Band = { start: string; end: string; direction: "up" | "down" };
type TimeScaleLike = { timeToCoordinate: (time: Time) => number | null };
export type BandRect = {
	key: string;
	left: number;
	width: number;
	direction: "up" | "down";
};

export const bandRects = (
	scale: TimeScaleLike,
	dates: string[],
	bands: Band[],
): BandRect[] =>
	bands.flatMap((b) => {
		const inside = dates.filter((d) => d >= b.start && d <= b.end);
		const first = inside[0];
		const last = inside[inside.length - 1];
		if (!first || !last) return [];
		const x1 = scale.timeToCoordinate(first as Time);
		const x2 = scale.timeToCoordinate(last as Time);
		if (x1 === null || x2 === null) return [];
		return [
			{
				key: `${b.start}-${b.direction}`,
				left: x1,
				width: Math.max(1, x2 - x1),
				direction: b.direction,
			},
		];
	});

export const normalise = (values: number[]): number[] => {
	const base = values[0];
	return base ? values.map((v) => (v / base - 1) * 100) : values.map(() => 0);
};

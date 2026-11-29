import { COMMON_HORIZONS } from "@toolbox/b-analysis-core";
import { avgVolume, close, gapAt, smaClose, tier } from "./priceMath";
import {
	type Draft,
	type Method,
	type Prepared,
	loc,
	pct,
	pctFr,
} from "./types";

export interface EarningsFactors {
	gap: number;
	preTrend: number;
	volumeRatio: number;
	ma200: number;
	ma50: number;
}

export interface EarningsGrade {
	factors: EarningsFactors;
	scores: {
		gap: number;
		preTrend: number;
		volume: number;
		ma200: number;
		ma50: number;
	};
	score: number;
	grade: "A" | "B" | "C" | "D";
}

// Weights and tiers from earnings-trade-analyzer (references/scoring_methodology.md).
export const gradeEarnings = (f: EarningsFactors): EarningsGrade => {
	const scores = {
		gap: tier(
			Math.abs(f.gap),
			[
				[0.1, 100],
				[0.07, 85],
				[0.05, 70],
				[0.03, 55],
				[0.01, 35],
			],
			15,
		),
		preTrend: tier(
			f.preTrend,
			[
				[0.15, 100],
				[0.1, 85],
				[0.05, 70],
				[0, 50],
				[-0.05, 30],
			],
			15,
		),
		volume: tier(
			f.volumeRatio,
			[
				[2, 100],
				[1.5, 80],
				[1.2, 60],
				[1, 40],
			],
			20,
		),
		ma200: tier(
			f.ma200,
			[
				[0.2, 100],
				[0.1, 85],
				[0.05, 70],
				[0, 55],
				[-0.05, 35],
			],
			15,
		),
		ma50: tier(
			f.ma50,
			[
				[0.1, 100],
				[0.05, 80],
				[0, 60],
				[-0.05, 35],
			],
			15,
		),
	};
	const score =
		0.25 * scores.gap +
		0.3 * scores.preTrend +
		0.2 * scores.volume +
		0.15 * scores.ma200 +
		0.1 * scores.ma50;
	const grade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";
	return { factors: f, scores, score, grade };
};

export const earningsFactors = (
	input: Prepared,
	i: number,
): EarningsFactors | undefined => {
	const bars = input.sorted;
	if (i < 200 || i >= bars.length) return undefined;
	const c = close(bars, i);
	const ma200 = smaClose(bars, i, 200);
	const ma50 = smaClose(bars, i, 50);
	const v60 = avgVolume(bars, i - 59, i);
	if (!ma200 || !ma50 || !(v60 > 0)) return undefined;
	return {
		gap: gapAt(bars, i),
		preTrend: close(bars, i - 1) / close(bars, i - 21) - 1,
		volumeRatio: avgVolume(bars, i - 19, i) / v60,
		ma200: c / ma200 - 1,
		ma50: c / ma50 - 1,
	};
};

/** Grade A or B: bet the earnings gap direction continues; C and D give no call. */
export const earningsScore: Method = {
	id: "earnings_score",
	draft(input) {
		const out: Draft[] = [];
		for (const e of input.earnings) {
			const i = input.dates.indexOf(e.session);
			const f = earningsFactors(input, i);
			if (!f) continue;
			const g = gradeEarnings(f);
			const strong = g.grade === "A" || g.grade === "B";
			const direction =
				!strong || f.gap === 0 ? "neutral" : f.gap > 0 ? "up" : "down";
			const event = input.eventAt.get(e.session);
			for (const horizon of COMMON_HORIZONS) {
				out.push({
					methodId: "earnings_score",
					ticker: input.stock.ticker,
					asOf: e.session,
					start: "after",
					direction,
					horizon,
					strength: Math.round(g.score),
					grade: g.grade,
					rationale: loc(
						`Score ${Math.round(g.score)} (${g.grade}): gap ${pct(f.gap)}, 20-day trend ${pct(f.preTrend)}, volume ×${f.volumeRatio.toFixed(2)}, ${pct(f.ma200)} vs MA200.`,
						`Score ${Math.round(g.score)} (${g.grade}) : gap ${pctFr(f.gap)}, tendance 20 j ${pctFr(f.preTrend)}, volume ×${f.volumeRatio.toFixed(2).replace(".", ",")}, ${pctFr(f.ma200)} vs MA200.`,
					),
					...(event ? { eventId: event.id } : {}),
				});
			}
		}
		return out;
	},
};

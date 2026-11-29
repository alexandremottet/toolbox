import { COMMON_HORIZONS } from "@toolbox/b-analysis-core";
import { type Scorer, detectMoves } from "@toolbox/b-analysis-quant";
import { closeLocation } from "./priceMath";
import { type Draft, type Prepared, loc } from "./types";

// stockbee-20pct-study references/cohort_mining_rules.md
export const COHORT_MIN_SAMPLE = 10;
export const COHORT_PRELIMINARY = 30;
export const CONTINUE_RATE = 0.58;
export const REVERSE_RATE = 0.42;

export interface StudiedMove {
	ticker: string;
	date: string;
	dir: 1 | -1;
	key: string;
	catalyst: string;
	closeQuality: "strong" | "mid" | "weak";
	eventId?: string;
	/** per horizon: end date and whether the abnormal return kept the move's direction */
	forward: Map<number, { endDate: string; continued: boolean }>;
}

export function studyMoves(
	inputs: readonly { input: Prepared; scorer: Scorer }[],
	market: Prepared["sorted"],
	until: string,
): StudiedMove[] {
	const out: StudiedMove[] = [];
	for (const { input, scorer } of inputs) {
		for (const m of detectMoves(input.sorted, market)) {
			if (m.fallback) continue;
			const dir: 1 | -1 = m.ar >= 0 ? 1 : -1;
			const event = input.eventAt.get(m.date);
			const catalyst = event?.category ?? "no_clear_news";
			const bar = input.sorted[input.dates.indexOf(m.date)];
			const cl = bar ? closeLocation(bar) : 0.5;
			const inDir = dir === 1 ? cl : 1 - cl;
			const forward = new Map<
				number,
				{ endDate: string; continued: boolean }
			>();
			for (const h of COMMON_HORIZONS) {
				const o = scorer.score(m.date, h, dir === 1 ? "up" : "down", until);
				if (typeof o !== "string")
					forward.set(h, {
						endDate: o.endDate,
						continued: o.abnormal * dir > 0,
					});
			}
			out.push({
				ticker: input.stock.ticker,
				date: m.date,
				dir,
				key: `${dir === 1 ? "up" : "down"}|${catalyst}`,
				catalyst,
				closeQuality: inDir >= 0.6 ? "strong" : inDir < 0.4 ? "weak" : "mid",
				...(event ? { eventId: event.id } : {}),
				forward,
			});
		}
	}
	return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * For each move, the cohort of earlier moves (all stocks) with the same direction and catalyst,
 * counting only those whose outcome was known before this move's date.
 */
export function moveCohortSignals(moves: readonly StudiedMove[]): Draft[] {
	const out: Draft[] = [];
	for (const m of moves) {
		for (const h of COMMON_HORIZONS) {
			const prior = moves.filter((p) => {
				const f = p.forward.get(h);
				return p.key === m.key && f !== undefined && f.endDate < m.date;
			});
			const n = prior.length;
			const k = prior.filter((p) => p.forward.get(h)?.continued).length;
			const rate = n ? k / n : 0;
			const enough = n >= COHORT_MIN_SAMPLE;
			const direction =
				enough && rate >= CONTINUE_RATE
					? m.dir === 1
						? "up"
						: "down"
					: enough && rate <= REVERSE_RATE
						? m.dir === 1
							? "down"
							: "up"
						: "neutral";
			const tag = !enough
				? "too_few"
				: n < COHORT_PRELIMINARY
					? "preliminary"
					: "cohort";
			const what = m.key.replace("|", " · ");
			out.push({
				methodId: "move_cohort",
				ticker: m.ticker,
				asOf: m.date,
				start: "after",
				direction,
				horizon: h,
				strength: n ? Math.round(100 * rate) : 0,
				label: `${k}/${n} ${tag}`,
				rationale: loc(
					`Cohort ${what}: ${k} of ${n} earlier moves continued over ${h} sessions${!enough ? " (fewer than 10: no call)" : n < COHORT_PRELIMINARY ? " (preliminary, under 30)" : ""}.`,
					`Cohorte ${what} : ${k} mouvements antérieurs sur ${n} ont continué à ${h} séances${!enough ? " (moins de 10 : pas d’avis)" : n < COHORT_PRELIMINARY ? " (préliminaire, moins de 30)" : ""}.`,
				),
				...(m.eventId ? { eventId: m.eventId } : {}),
			});
		}
	}
	return out;
}

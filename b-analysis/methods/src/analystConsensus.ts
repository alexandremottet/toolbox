import { COMMON_HORIZONS } from "@toolbox/b-analysis-core";
import { addCalendarDays, lowerBound } from "@toolbox/b-analysis-quant";
import { type Draft, type GradeRow, type Method, loc } from "./types";

export const CONSENSUS_SHIFT = 0.05;

/** Balance of ratings from −1 (all strong sell) to +1 (all strong buy). */
export const netRating = (g: GradeRow): number | undefined => {
	const total = g.strongBuy + g.buy + g.hold + g.sell + g.strongSell;
	return total > 0
		? (2 * g.strongBuy + g.buy - g.sell - 2 * g.strongSell) / (2 * total)
		: undefined;
};

const nextMonth = (date: string): string => {
	const y = Number(date.slice(0, 4));
	const m = Number(date.slice(5, 7));
	return m === 12
		? `${y + 1}-01-01`
		: `${y}-${String(m + 1).padStart(2, "0")}-01`;
};

/**
 * Monthly rating counts. A month's counts are only taken as known from the first session of the
 * following month, so a revision during the month never leaks into an earlier call.
 */
export const analystConsensus: Method = {
	id: "analyst_consensus",
	draft(input) {
		const rows = [...input.grades].sort((a, b) => (a.date < b.date ? -1 : 1));
		const out: Draft[] = [];
		for (let r = 1; r < rows.length; r++) {
			const prev = netRating(rows[r - 1] as GradeRow);
			const cur = netRating(rows[r] as GradeRow);
			if (prev === undefined || cur === undefined) continue;
			const shift = cur - prev;
			const known = nextMonth((rows[r] as GradeRow).date);
			const i = lowerBound(input.dates, known);
			const asOf = input.dates[i];
			if (!asOf || addCalendarDays(known, 7) < asOf) continue;
			const direction =
				shift >= CONSENSUS_SHIFT
					? "up"
					: shift <= -CONSENSUS_SHIFT
						? "down"
						: "neutral";
			const g = rows[r] as GradeRow;
			const pts = (x: number) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(0)}`;
			for (const horizon of COMMON_HORIZONS) {
				out.push({
					methodId: "analyst_consensus",
					ticker: input.stock.ticker,
					asOf,
					start: "after",
					direction,
					horizon,
					strength: Math.round(50 + 50 * cur),
					label: `${pts(shift)} pts`,
					rationale: loc(
						`${g.date.slice(0, 7)}: ${g.strongBuy + g.buy} buy, ${g.hold} hold, ${g.sell + g.strongSell} sell; balance ${pts(cur)} (${pts(shift)} vs previous month).`,
						`${g.date.slice(0, 7)} : ${g.strongBuy + g.buy} achat, ${g.hold} conserver, ${g.sell + g.strongSell} vente ; solde ${pts(cur)} (${pts(shift)} vs mois précédent).`,
					),
				});
			}
		}
		return out;
	},
};

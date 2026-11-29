import { type Regime, type Signal, sha1 } from "@toolbox/b-analysis-core";
import {
	type RegimeDay,
	type Scorer,
	regimeAt,
} from "@toolbox/b-analysis-quant";
import type { Draft } from "./types";

export const signalId = (d: Draft): string =>
	`sg_${sha1([d.methodId, d.ticker, d.asOf, d.horizon, d.eventId ?? "", d.label ?? ""].join("|")).slice(0, 14)}`;

/** Judges a draft with the same rule as article predictions, and tags the market regime. */
export function scoreDraft(
	d: Draft,
	scorer: Scorer,
	regime: readonly RegimeDay[],
	until: string,
): Signal {
	const at = regimeAt(regime, d.asOf) as Regime | undefined;
	const base: Signal = {
		...d,
		id: signalId(d),
		verdict: "pending",
		...(at ? { regime: at } : {}),
	};
	const o = scorer.score(d.asOf, d.horizon, d.direction, until);
	if (o === "pending" || o === "unscorable") return { ...base, verdict: o };
	const end = regimeAt(regime, o.endDate) as Regime | undefined;
	const sign = d.direction === "up" ? 1 : -1;
	const postmortem =
		Math.sign(o.ret) === sign
			? "true_positive"
			: at && end && at !== end
				? "regime_mismatch"
				: "false_positive";
	return {
		...base,
		verdict: o.verdict,
		outcome: {
			endDate: o.endDate,
			ret: o.ret,
			abnormal: o.abnormal,
			threshold: o.threshold,
			mfe: o.mfe,
			mae: o.mae,
			baselineHitRate: o.baselineHitRate,
			...(end ? { regimeAtEnd: end } : {}),
			postmortem,
		},
	};
}

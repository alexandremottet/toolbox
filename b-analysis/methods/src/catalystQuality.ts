import {
	COMMON_HORIZONS,
	type Event,
	type PriceBar,
} from "@toolbox/b-analysis-core";
import { avgVolume, close } from "./priceMath";
import { type Draft, type Method, type Prepared, loc } from "./types";

export type CatalystType =
	| "guidance_change"
	| "earnings"
	| "m_and_a"
	| "regulatory_approval"
	| "major_contract"
	| "major_partnership"
	| "product_launch"
	| "analyst_action"
	| "story_theme"
	| "unknown";

export type EpState =
	| "ACTIONABLE_DAY1"
	| "DAY1_WATCH"
	| "DELAYED_EP_WATCH"
	| "CATALYST_WATCH"
	| "REJECT";

// stockbee-episodic-pivot-analyzer CATALYST_BASE_SCORES; a guidance cut weighs like a raise on the way down.
export const CATALYST_BASE: Record<CatalystType, number> = {
	guidance_change: 95,
	earnings: 88,
	m_and_a: 84,
	regulatory_approval: 82,
	major_contract: 76,
	major_partnership: 72,
	product_launch: 66,
	analyst_action: 54,
	story_theme: 50,
	unknown: 35,
};

const has = (re: RegExp, text: string) => re.test(text);

export const catalystType = (e: Event): CatalystType => {
	const text = `${e.title.en} ${e.summary.en}`.toLowerCase();
	switch (e.category) {
		case "guidance":
			return "guidance_change";
		case "earnings":
			return has(
				/\b(raise[sd]?|raising|boost|hike|lift)\w*\b.*\b(guidance|outlook|forecast)|\b(guidance|outlook|forecast)\b.*\b(raise[sd]?|cut|lower)/,
				text,
			)
				? "guidance_change"
				: "earnings";
		case "m_and_a":
			return "m_and_a";
		case "legal_regulatory":
			return has(/\b(approv|clear|authori[sz])/, text)
				? "regulatory_approval"
				: "unknown";
		case "product_launch":
			return "product_launch";
		case "analyst_action":
			return "analyst_action";
		default:
			if (has(/\b(contract|order|customer win|deal with)\b/, text))
				return "major_contract";
			if (has(/\b(partner|partnership|collaborat)/, text))
				return "major_partnership";
			if (
				has(
					/\b(ai|artificial intelligence|crypto|nuclear|robotics|quantum)\b/,
					text,
				)
			)
				return "story_theme";
			return "unknown";
	}
};

export interface EpScore {
	type: CatalystType;
	direction: 1 | -1;
	parts: {
		catalyst: number;
		price: number;
		volume: number;
		revaluation: number;
		liquidity: number;
		risk: number;
	};
	score: number;
	state: EpState;
}

const stepScore = (
	x: number,
	steps: readonly (readonly [number, number])[],
	floor: number,
) => {
	for (const [min, s] of steps) if (x >= min) return s;
	return floor;
};

/** The skill's 100-point grid, read in the direction of the day's move (a gap down is a mirrored EP). */
export function scoreEp(
	e: Event,
	bars: readonly PriceBar[],
	i: number,
): EpScore | undefined {
	const bar = bars[i];
	const prev = bars[i - 1];
	if (!bar || !prev || i < 50 || !(prev.adjClose > 0)) return undefined;
	const dayRet = bar.adjClose / prev.adjClose - 1;
	const d: 1 | -1 = dayRet >= 0 ? 1 : -1;
	const move = d * dayRet * 100;
	const gap = d * (bar.open / prev.adjClose - 1) * 100;
	const loc =
		bar.high > bar.low
			? (100 * (d === 1 ? bar.close - bar.low : bar.high - bar.close)) /
				(bar.high - bar.low)
			: 50;
	const range = ((bar.high - bar.low) / prev.close) * 100;
	const risk =
		bar.close > 0
			? (100 * (d === 1 ? bar.close - bar.low : bar.high - bar.close)) /
				bar.close
			: 0;
	const avg50 = avgVolume(bars, i - 50, i - 1);
	const volRatio = avg50 > 0 ? bar.volume / avg50 : 0;
	const prior20 = d * (close(bars, i - 1) / close(bars, i - 21) - 1) * 100;

	const type = catalystType(e);
	const text = `${e.title.en} ${e.summary.en}`.toLowerCase();
	let base = CATALYST_BASE[type];
	if (
		/\b(first|record|accelerat|inflect|turnaround|transform|breakthrough)/.test(
			text,
		)
	)
		base += 6;
	if (
		d === 1 &&
		/\b(secondary offering|dilution|investigation|downgrade|lawsuit|resignation)/.test(
			text,
		)
	)
		base -= 12;
	const catalyst = Math.max(0, Math.min(100, base)) * 0.35;

	let price = stepScore(
		move,
		[
			[12, 12],
			[8, 10],
			[4, 8],
			[2, 4],
		],
		0,
	);
	price += gap >= 4 ? 4 : gap >= 2 ? 2 : 0;
	price += loc >= 80 ? 4 : loc >= 60 ? 2 : loc < 40 ? -4 : 0;
	price += range >= 6 ? 2 : 0;
	price = Math.max(0, Math.min(20, price));

	let volume = stepScore(
		volRatio,
		[
			[10, 20],
			[5, 17],
			[3, 14],
			[1.5, 8],
		],
		2,
	);
	if (bar.volume >= 9_000_000 && volume < 20) volume += 3;
	volume = Math.min(20, volume);

	// mega caps: the skill takes 1 point off for market caps above $100B
	const revaluation = Math.max(
		0,
		stepScore(
			-prior20,
			[
				[-5, 8],
				[-15, 6],
				[-30, 3],
			],
			1,
		) - 1,
	);
	const dollarVolume = bar.close * bar.volume;
	const liquidity =
		dollarVolume >= 50e6
			? 10
			: dollarVolume >= 10e6
				? 8
				: dollarVolume >= 2e6
					? 4
					: 1;
	const riskScore = risk <= 4 ? 5 : risk <= 7 ? 3.5 : risk <= 10 ? 1.5 : 0;

	const parts = {
		catalyst,
		price,
		volume,
		revaluation,
		liquidity,
		risk: riskScore,
	};
	const score = catalyst + price + volume + revaluation + liquidity + riskScore;
	const moveOk = move >= 4 || gap >= 4;
	const volumeOk = volRatio >= 1.5 || bar.volume >= 300_000;
	const weakClose = loc < 40;
	const wide = risk > 10;
	const state: EpState =
		score >= 85 && moveOk && volumeOk && !weakClose && !wide
			? "ACTIONABLE_DAY1"
			: score >= 75 && moveOk && volumeOk && !weakClose && !wide
				? "DAY1_WATCH"
				: score >= 70 && (wide || weakClose)
					? "DELAYED_EP_WATCH"
					: type !== "unknown" && !moveOk && score >= 55
						? "CATALYST_WATCH"
						: "REJECT";
	return { type, direction: d, parts, score, state };
}

const TYPE_FR: Record<CatalystType, string> = {
	guidance_change: "changement de prévisions",
	earnings: "résultats",
	m_and_a: "fusion-acquisition",
	regulatory_approval: "autorisation réglementaire",
	major_contract: "gros contrat",
	major_partnership: "partenariat",
	product_launch: "lancement de produit",
	analyst_action: "action d’analyste",
	story_theme: "thème",
	unknown: "non classé",
};

/** Strong catalyst confirmed by price and volume on the reaction day → bet on continuation. */
export const catalystQuality: Method = {
	id: "catalyst_quality",
	draft(input: Prepared) {
		const out: Draft[] = [];
		for (const [session, e] of input.eventAt) {
			const i = input.dates.indexOf(session);
			const ep = scoreEp(e, input.sorted, i);
			if (!ep) continue;
			const go = ep.state === "ACTIONABLE_DAY1" || ep.state === "DAY1_WATCH";
			const direction = go ? (ep.direction === 1 ? "up" : "down") : "neutral";
			for (const horizon of COMMON_HORIZONS) {
				out.push({
					methodId: "catalyst_quality",
					ticker: input.stock.ticker,
					asOf: session,
					start: "after",
					direction,
					horizon,
					strength: Math.round(ep.score),
					label: ep.state,
					rationale: loc(
						`${ep.type.replace(/_/g, " ")} catalyst, score ${Math.round(ep.score)}/100 → ${ep.state}.`,
						`Catalyseur ${TYPE_FR[ep.type]}, score ${Math.round(ep.score)}/100 → ${ep.state}.`,
					),
					eventId: e.id,
				});
			}
		}
		return out;
	},
};

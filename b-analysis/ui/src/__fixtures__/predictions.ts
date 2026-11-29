import { type Prediction, type Source, loc } from "@toolbox/b-analysis-core";
import type { PublisherStatRow } from "../domain/PublisherStats";

const source = (
	publisher: string,
	publishedAt: string,
	slug: string,
	title: string,
): Source => ({
	publisher,
	publishedAt,
	title,
	url: `https://example.com/${slug}`,
	kind: "fmp_article",
});

export const nvdaPredictions: Prediction[] = [
	{
		id: "pr_fixture_01",
		eventId: "ev_nvda_20230525_guid",
		ticker: "NVDA",
		source: source(
			"Northbridge Research",
			"2023-05-25",
			"nvda-target-500",
			"Raising our target to $500",
		),
		claim: loc(
			"NVDA will reach $500 within six months",
			"NVDA atteindra 500 $ d’ici six mois",
		),
		quote:
			"We see a path to $500 as data-centre estimates reset materially higher.",
		direction: "up",
		horizonDays: 126,
		target: { metric: "price", value: 500, currency: "USD" },
		confidence: 0.7,
		outcome: {
			measuredAt: "2023-11-21",
			actual: 499.44,
			changePct: 0.315,
			abnormalPct: 0.262,
			baselineHitRate: 0.41,
		},
		verdict: "partly",
	},
	{
		id: "pr_fixture_02",
		ticker: "NVDA",
		source: source(
			"Valuation Weekly",
			"2023-05-26",
			"nvda-bubble",
			"The AI trade has run too far",
		),
		claim: loc(
			"NVDA will fall back below $300 by the summer",
			"NVDA repassera sous 300 $ d’ici l’été",
		),
		quote:
			"At 50 times forward sales, this cannot hold. Expect a round trip below $300.",
		direction: "down",
		horizonDays: 60,
		target: { metric: "price", value: 300, currency: "USD" },
		confidence: 0.5,
		outcome: {
			measuredAt: "2023-08-22",
			actual: 456.68,
			changePct: 0.191,
			abnormalPct: 0.152,
			baselineHitRate: 0.38,
		},
		verdict: "wrong",
	},
	{
		id: "pr_fixture_03",
		eventId: "ev_nvda_20230823_earn",
		ticker: "NVDA",
		source: source(
			"Chip Street Letter",
			"2023-08-21",
			"nvda-sell-the-news",
			"Earnings preview",
		),
		claim: loc(
			"NVDA will sell off after its August earnings despite a beat",
			"NVDA reculera après ses résultats d’août malgré une bonne surprise",
		),
		quote: "Everyone knows it will beat. The risk is a sell-the-news reaction.",
		direction: "down",
		horizonDays: 20,
		confidence: 0.55,
		outcome: {
			measuredAt: "2023-09-21",
			actual: 410.17,
			changePct: -0.13,
			abnormalPct: -0.098,
			baselineHitRate: 0.45,
		},
		verdict: "right",
	},
	{
		id: "pr_fixture_04",
		eventId: "ev_nvda_20231017_export",
		ticker: "NVDA",
		source: source(
			"Northbridge Research",
			"2023-10-18",
			"nvda-china",
			"China curbs are a speed bump",
		),
		claim: loc(
			"Export curbs will not dent NVDA beyond a few weeks",
			"Les restrictions n’affecteront pas NVDA au-delà de quelques semaines",
		),
		quote:
			"Demand outside China more than absorbs the lost units; buy the dip.",
		direction: "up",
		horizonDays: 20,
		confidence: 0.65,
		outcome: {
			measuredAt: "2023-11-14",
			actual: 496.56,
			changePct: 0.13,
			abnormalPct: 0.047,
			baselineHitRate: 0.52,
		},
		verdict: "right",
	},
	{
		id: "pr_fixture_05",
		ticker: "NVDA",
		source: source(
			"Valuation Weekly",
			"2023-12-20",
			"nvda-2024",
			"2024 outlook",
		),
		claim: loc(
			"NVDA will lag the S&P 500 in H1 2024",
			"NVDA fera moins bien que le S&P 500 au S1 2024",
		),
		quote: "Supply catches up with demand in 2024, and multiples compress.",
		direction: "down",
		horizonDays: 120,
		confidence: 0.4,
		verdict: "pending",
	},
	{
		id: "pr_fixture_06",
		ticker: "NVDA",
		source: source(
			"Chip Street Letter",
			"2023-06-12",
			"nvda-long-run",
			"AI is a decade-long story",
		),
		claim: loc(
			"AI will transform Nvidia over the decade",
			"L’IA transformera Nvidia sur la décennie",
		),
		quote: "This is the iPhone moment for AI.",
		direction: "up",
		horizonDays: 2520,
		confidence: 0.3,
		verdict: "unscorable",
	},
];

export const publisherStats: PublisherStatRow[] = [
	{ publisher: "Northbridge Research", n: 24, hitRate: 0.63, baseline: 0.48 },
	{ publisher: "Chip Street Letter", n: 17, hitRate: 0.53, baseline: 0.47 },
	{ publisher: "Valuation Weekly", n: 31, hitRate: 0.35, baseline: 0.44 },
];

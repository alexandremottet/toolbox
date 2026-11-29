import { type Group, type Trend, loc } from "@toolbox/b-analysis-core";

export const semis: Group = {
	id: "semis",
	name: loc("Semiconductors", "Semi-conducteurs"),
	members: ["NVDA", "ASML"],
	sharedTrends: [
		{
			trendIds: ["tr_nvda_1", "tr_asml_1"],
			start: "2023-01-03",
			end: "2023-07-31",
			direction: "up",
			commonReason: loc(
				"Generative-AI capex cycle lifts the whole chip supply chain.",
				"Le cycle d’investissement dans l’IA générative porte toute la chaîne des semi-conducteurs.",
			),
			eventIds: ["ev_nvda_20230525_guid"],
		},
		{
			trendIds: ["tr_nvda_2", "tr_asml_2"],
			start: "2023-08-01",
			end: "2023-10-26",
			direction: "down",
			commonReason: loc(
				"Higher long-term rates and new US export curbs on China.",
				"Hausse des taux longs et nouvelles restrictions américaines vers la Chine.",
			),
			eventIds: ["ev_nvda_20231017_export"],
		},
		{
			trendIds: ["tr_nvda_3", "tr_asml_3"],
			start: "2023-10-27",
			end: "2023-12-29",
			direction: "up",
			commonReason: loc(
				"Year-end rally as rate-cut hopes return.",
				"Rallye de fin d’année avec le retour des espoirs de baisse des taux.",
			),
			eventIds: [],
		},
	],
};

export const nvdaTrends: Trend[] = [
	{
		id: "tr_nvda_1",
		ticker: "NVDA",
		start: "2023-01-03",
		end: "2023-08-31",
		direction: "up",
		changePct: 2.448,
		maxDrawdownPct: -0.12,
		drivers: ["ev_nvda_20230525_guid", "ev_nvda_20230529_computex"],
		reason: loc(
			"AI data-centre demand.",
			"Demande des centres de données pour l’IA.",
		),
	},
	{
		id: "tr_nvda_2",
		ticker: "NVDA",
		start: "2023-09-01",
		end: "2023-10-26",
		direction: "down",
		changePct: -0.183,
		maxDrawdownPct: -0.183,
		drivers: ["ev_nvda_20231017_export"],
		reason: loc(
			"Rates and China export curbs.",
			"Taux et restrictions vers la Chine.",
		),
	},
	{
		id: "tr_nvda_3",
		ticker: "NVDA",
		start: "2023-10-27",
		end: "2023-12-29",
		direction: "up",
		changePct: 0.228,
		maxDrawdownPct: -0.07,
		drivers: [],
		reason: loc("Year-end rally.", "Rallye de fin d’année."),
	},
];

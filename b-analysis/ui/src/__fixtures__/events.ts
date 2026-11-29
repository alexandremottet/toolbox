import { type Event, type Source, loc } from "@toolbox/b-analysis-core";

const src = (
	publisher: string,
	title: string,
	url: string,
	publishedAt: string,
	kind: Source["kind"] = "fmp_news",
): Source => ({ publisher, title, url, publishedAt, kind });

const meta = {
	promptVersion: "v1",
	inputHash: "fixture",
	model: "fixture",
	at: "2024-01-15T09:00:00+00:00",
};

export const guidanceShock: Event = {
	id: "ev_nvda_20230525_guid",
	tickers: ["NVDA"],
	date: "2023-05-24",
	timestamp: "2023-05-24T16:20:00-04:00",
	category: "guidance",
	title: loc(
		"Nvidia guides Q2 revenue to $11B, 50% above consensus",
		"Nvidia prévoit 11 Md$ de CA au T2, 50 % au-dessus du consensus",
	),
	summary: loc(
		"After the close, Nvidia reported Q1 FY24 results and guided Q2 revenue to about $11.0B against a ~$7.2B consensus, citing surging data-centre demand for generative-AI chips.",
		"Après la clôture, Nvidia a publié ses résultats du T1 2024 et annoncé environ 11,0 Md$ de chiffre d’affaires pour le T2, contre un consensus d’environ 7,2 Md$, porté par la demande des centres de données en puces d’IA générative.",
	),
	reasoning: loc(
		"The size of the guidance gap, not the quarter itself, explains the move: the beat on Q1 was modest, the outlook was not.",
		"C’est l’ampleur de l’écart sur les prévisions, plus que le trimestre lui-même, qui explique le mouvement.",
	),
	sources: [
		src(
			"NVIDIA Newsroom",
			"NVIDIA Announces Financial Results for First Quarter Fiscal 2024",
			"https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-first-quarter-fiscal-2024",
			"2023-05-24T16:20:00-04:00",
			"fmp_press",
		),
		src(
			"SEC EDGAR",
			"NVIDIA Corp 8-K, Item 2.02",
			"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810&type=8-K",
			"2023-05-24T16:25:00-04:00",
			"sec_filing",
		),
	],
	expectedImpact: "up",
	confidence: 0.94,
	reaction: {
		sessionDate: "2023-05-25",
		ret: { d1: 0.2437, d5: 0.3135, d20: 0.3852 },
		abnormal: { d1: 0.2358, d5: 0.2961, d20: 0.3214 },
		car: 0.2961,
		zScore: 7.8,
		volumeRatio: 3.4,
		benchmark: "^GSPC",
	},
	expectations: [
		{ kind: "guidance", expected: 7.15e9, actual: 11.0e9, surprisePct: 0.538 },
		{ kind: "revenue", expected: 6.52e9, actual: 7.19e9, surprisePct: 0.103 },
		{ kind: "eps", expected: 0.92, actual: 1.09, surprisePct: 0.185 },
	],
	confounded: false,
	confoundedBy: [],
	analysis: meta,
};

export const analystUpgrades: Event = {
	id: "ev_nvda_20230525_pt",
	tickers: ["NVDA"],
	date: "2023-05-25",
	category: "analyst_action",
	title: loc(
		"Wall Street lifts Nvidia price targets after the guide",
		"Wall Street relève ses objectifs de cours sur Nvidia",
	),
	summary: loc(
		"More than a dozen brokers raised their targets the morning after the guidance, several to $500 and above.",
		"Plus d’une douzaine de courtiers ont relevé leurs objectifs le lendemain matin, plusieurs à 500 $ et plus.",
	),
	reasoning: loc(
		"Same session as the guidance shock: its effect cannot be separated.",
		"Même séance que le choc sur les prévisions : son effet ne peut pas être isolé.",
	),
	sources: [
		src(
			"Reuters",
			"Nvidia shares soar as AI demand powers forecast",
			"https://www.reuters.com/technology/nvidia-forecast-2023-05-25/",
			"2023-05-25T08:10:00-04:00",
		),
	],
	expectedImpact: "up",
	confidence: 0.6,
	reaction: {
		sessionDate: "2023-05-25",
		ret: { d1: 0.2437, d5: 0.3135, d20: 0.3852 },
		abnormal: { d1: 0.2358, d5: 0.2961, d20: 0.3214 },
		car: 0.2961,
		zScore: 7.8,
		volumeRatio: 3.4,
		benchmark: "^GSPC",
	},
	expectations: [
		{ kind: "price_target", expected: 365, actual: 500, surprisePct: 0.37 },
	],
	confounded: true,
	confoundedBy: ["ev_nvda_20230525_guid"],
};

export const computex: Event = {
	id: "ev_nvda_20230529_computex",
	tickers: ["NVDA"],
	date: "2023-05-29",
	category: "product_launch",
	title: loc(
		"Computex keynote: DGX GH200 and Spectrum-X unveiled",
		"Keynote Computex : présentation du DGX GH200 et de Spectrum-X",
	),
	summary: loc(
		"Jensen Huang presented the GH200 Grace Hopper superchip in full production and a new Ethernet platform for AI. The stock briefly crossed a $1 trillion market cap the next day.",
		"Jensen Huang a présenté la puce GH200 Grace Hopper en pleine production et une plateforme Ethernet pour l’IA. L’action a brièvement dépassé 1 000 Md$ de capitalisation le lendemain.",
	),
	reasoning: loc(
		"Follow-through on the AI narrative.",
		"Prolongement du récit IA.",
	),
	sources: [
		src(
			"NVIDIA Newsroom",
			"NVIDIA Grace Hopper Superchips in Full Production",
			"https://nvidianews.nvidia.com/news/computex-2023",
			"2023-05-28T23:00:00-04:00",
			"fmp_press",
		),
	],
	expectedImpact: "up",
	confidence: 0.55,
	reaction: {
		sessionDate: "2023-05-30",
		ret: { d1: 0.0299, d5: 0.0042, d20: 0.0571 },
		abnormal: { d1: 0.0298, d5: -0.0121, d20: 0.0275 },
		car: 0.0172,
		zScore: 1.4,
		volumeRatio: 2.1,
		benchmark: "^GSPC",
	},
	expectations: [],
	confounded: false,
	confoundedBy: [],
};

export const augustEarnings: Event = {
	id: "ev_nvda_20230823_earn",
	tickers: ["NVDA"],
	date: "2023-08-23",
	timestamp: "2023-08-23T16:20:00-04:00",
	category: "earnings",
	title: loc(
		"Q2 FY24: revenue $13.5B, Q3 guided to $16B",
		"T2 2024 : CA de 13,5 Md$, T3 prévu à 16 Md$",
	),
	summary: loc(
		"Revenue doubled year on year and beat by 20%, data-centre sales hit $10.3B and a $25B buyback was announced. The stock barely moved: the beat was largely expected.",
		"Le CA a doublé sur un an et dépassé le consensus de 20 %, les ventes centres de données ont atteint 10,3 Md$ et un rachat d’actions de 25 Md$ a été annoncé. L’action a peu bougé : la surprise était largement attendue.",
	),
	reasoning: loc(
		"Whisper numbers were above consensus; a classic case of a beat already priced in.",
		"Les attentes officieuses dépassaient le consensus : un cas typique de bonne nouvelle déjà intégrée.",
	),
	sources: [
		src(
			"NVIDIA Newsroom",
			"NVIDIA Announces Financial Results for Second Quarter Fiscal 2024",
			"https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-second-quarter-fiscal-2024",
			"2023-08-23T16:20:00-04:00",
			"fmp_press",
		),
		src(
			"CNBC",
			"Nvidia stock barely moves despite blowout quarter",
			"https://www.cnbc.com/2023/08/24/nvidia-shares-after-earnings.html",
			"2023-08-24T15:30:00-04:00",
		),
	],
	expectedImpact: "up",
	confidence: 0.82,
	reaction: {
		sessionDate: "2023-08-24",
		ret: { d1: 0.001, d5: 0.0465, d20: -0.0732 },
		abnormal: { d1: 0.0118, d5: 0.0291, d20: -0.0598 },
		car: 0.0291,
		zScore: 0.4,
		volumeRatio: 2.2,
		benchmark: "^GSPC",
	},
	expectations: [
		{ kind: "revenue", expected: 11.22e9, actual: 13.51e9, surprisePct: 0.204 },
		{ kind: "eps", expected: 2.09, actual: 2.7, surprisePct: 0.292 },
		{ kind: "guidance", expected: 12.6e9, actual: 16.0e9, surprisePct: 0.27 },
	],
	confounded: false,
	confoundedBy: [],
	analysis: meta,
};

export const exportCurbs: Event = {
	id: "ev_nvda_20231017_export",
	tickers: ["NVDA", "ASML"],
	date: "2023-10-17",
	category: "legal_regulatory",
	title: loc(
		"US tightens AI-chip export rules to China",
		"Les États-Unis durcissent les exportations de puces IA vers la Chine",
	),
	summary: loc(
		"The Commerce Department closed loopholes that had let Nvidia sell the A800 and H800 in China, and widened curbs on chipmaking tools.",
		"Le département du Commerce a fermé les brèches qui permettaient à Nvidia de vendre les A800 et H800 en Chine, et élargi les restrictions sur les équipements de fabrication.",
	),
	reasoning: loc(
		"China was 20–25% of data-centre revenue; the hit was partly offset by demand elsewhere.",
		"La Chine représentait 20 à 25 % du CA centres de données ; l’impact a été en partie compensé ailleurs.",
	),
	sources: [
		src(
			"U.S. Department of Commerce",
			"Commerce Strengthens Restrictions on Advanced Computing Semiconductors",
			"https://www.bis.doc.gov/index.php/documents/about-bis/newsroom/press-releases/3355",
			"2023-10-17T09:00:00-04:00",
			"other",
		),
		src(
			"SEC EDGAR",
			"NVIDIA Corp 8-K, Item 8.01",
			"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810&type=8-K&dateb=20231024",
			"2023-10-24T06:05:00-04:00",
			"sec_filing",
		),
	],
	expectedImpact: "down",
	confidence: 0.88,
	reaction: {
		sessionDate: "2023-10-17",
		ret: { d1: -0.0468, d5: -0.0898, d20: 0.0516 },
		abnormal: { d1: -0.0456, d5: -0.0612, d20: 0.0187 },
		car: -0.0612,
		zScore: -2.6,
		volumeRatio: 1.8,
		benchmark: "^GSPC",
	},
	expectations: [],
	confounded: false,
	confoundedBy: [],
};

export const novemberEarnings: Event = {
	id: "ev_nvda_20231121_earn",
	tickers: ["NVDA"],
	date: "2023-11-21",
	category: "earnings",
	title: loc(
		"Q3 FY24: revenue $18.1B, warns on China",
		"T3 2024 : CA de 18,1 Md$, avertissement sur la Chine",
	),
	summary: loc(
		"Another large beat, but management warned China sales would fall significantly in Q4 because of the new rules.",
		"Nouvelle forte surprise, mais la direction a prévenu que les ventes en Chine chuteraient nettement au T4 à cause des nouvelles règles.",
	),
	reasoning: loc(
		"Beat offset by China warning.",
		"Surprise compensée par l’avertissement sur la Chine.",
	),
	sources: [
		src(
			"NVIDIA Newsroom",
			"NVIDIA Announces Financial Results for Third Quarter Fiscal 2024",
			"https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2024",
			"2023-11-21T16:20:00-05:00",
			"fmp_press",
		),
	],
	expectedImpact: "up",
	confidence: 0.7,
	reaction: {
		sessionDate: "2023-11-22",
		ret: { d1: -0.0246, d5: -0.0431, d20: -0.0087 },
		abnormal: { d1: -0.0287, d5: -0.0502, d20: -0.0311 },
		car: -0.0502,
		zScore: -1.5,
		volumeRatio: 1.9,
		benchmark: "^GSPC",
	},
	expectations: [
		{ kind: "revenue", expected: 16.18e9, actual: 18.12e9, surprisePct: 0.12 },
		{ kind: "eps", expected: 3.37, actual: 4.02, surprisePct: 0.193 },
	],
	confounded: false,
	confoundedBy: [],
};

export const nvdaEvents: Event[] = [
	guidanceShock,
	analystUpgrades,
	computex,
	augustEarnings,
	exportCurbs,
	novemberEarnings,
];

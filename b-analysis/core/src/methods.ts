import { z } from "zod";
import { LocalizedSchema } from "./i18n";

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const METHOD_IDS = [
	"articles",
	"earnings_score",
	"pead",
	"catalyst_quality",
	"news_failure",
	"move_cohort",
	"analyst_consensus",
] as const;
export const MethodIdSchema = z.enum(METHOD_IDS);
export type MethodId = z.infer<typeof MethodIdSchema>;

/** Trading sessions every method is compared on; PEAD adds 60. */
export const COMMON_HORIZONS = [5, 20] as const;

export const REGIMES = ["normal", "caution", "high", "severe"] as const;
export const RegimeSchema = z.enum(REGIMES);
export type Regime = z.infer<typeof RegimeSchema>;

export const POSTMORTEMS = [
	"true_positive",
	"false_positive",
	"regime_mismatch",
] as const;

export const SignalOutcomeSchema = z.object({
	endDate: IsoDate,
	ret: z.number(),
	abnormal: z.number(),
	/** residual std × √h: an abnormal return beyond this counts as a clear move */
	threshold: z.number(),
	mfe: z.number(),
	mae: z.number(),
	baselineHitRate: z.number(),
	regimeAtEnd: RegimeSchema.optional(),
	postmortem: z.enum(POSTMORTEMS).optional(),
});
export type SignalOutcome = z.infer<typeof SignalOutcomeSchema>;

export const SignalSchema = z.object({
	id: z.string(),
	methodId: MethodIdSchema,
	ticker: z.string(),
	/** decision at this session's close: the method saw nothing later */
	asOf: IsoDate,
	/** 'before': the horizon includes the event's own reaction; 'after': it starts once the reaction is known */
	start: z.enum(["before", "after"]),
	direction: z.enum(["up", "down", "neutral"]),
	horizon: z.number().int().positive(),
	strength: z.number().optional(),
	grade: z.string().optional(),
	label: z.string().optional(),
	rationale: LocalizedSchema,
	eventId: z.string().optional(),
	regime: RegimeSchema.optional(),
	outcome: SignalOutcomeSchema.optional(),
	verdict: z.enum(["right", "wrong", "partly", "pending", "unscorable"]),
});
export type Signal = z.infer<typeof SignalSchema>;

export const NewsFailureClusterSchema = z.object({
	date: IsoDate,
	eventIds: z.array(z.string()),
	z3: z.number(),
});

export const NewsFailureSchema = z.object({
	ticker: z.string(),
	period: z.string(),
	newsDirection: z.enum(["up", "down"]),
	verdict: z.enum(["CONFIRMED", "NOT_CONFIRMED", "INSUFFICIENT_EVIDENCE"]),
	reason: z.string().optional(),
	actualReaction: z.enum([
		"FAILED_TO_RALLY",
		"FAILED_TO_SELL_OFF",
		"RALLIED",
		"SOLD_OFF",
		"MIXED_REACTION",
		"NO_DATA",
	]),
	n: z.number().int(),
	driftStat: z.number().optional(),
	respondedRatio: z.number().optional(),
	clusters: z.array(NewsFailureClusterSchema),
});
export type NewsFailure = z.infer<typeof NewsFailureSchema>;

export const SignalsFileSchema = z.object({
	ticker: z.string(),
	generatedAt: z.string(),
	asOf: IsoDate,
	signals: z.array(SignalSchema),
	newsFailures: z.array(NewsFailureSchema).default([]),
	notes: z.array(z.string()).default([]),
});
export type SignalsFile = z.infer<typeof SignalsFileSchema>;

export const ALPHA_STATUSES = [
	"RESIDUAL_EDGE",
	"BASELINE_EXPLAINED",
	"RESIDUAL_FRAGILE",
	"INSUFFICIENT_EVIDENCE",
] as const;

export const AlphaSchema = z.object({
	status: z.enum(ALPHA_STATUSES),
	days: z.number().int(),
	exposedDays: z.number().int(),
	alphaAnnual: z.number(),
	tStat: z.number(),
	beta: z.number(),
	r2: z.number(),
	/** alpha sign in the first and second half of the sample */
	halves: z.tuple([z.number(), z.number()]),
});
export type Alpha = z.infer<typeof AlphaSchema>;

export const RateSchema = z.object({
	n: z.number().int(),
	right: z.number().int(),
	partly: z.number().int(),
	wrong: z.number().int(),
	hitRate: z.number(),
	ci: z.tuple([z.number(), z.number()]),
	baseline: z.number(),
	edge: z.number(),
	meanAbnormal: z.number(),
});
export type Rate = z.infer<typeof RateSchema>;

export const MethodStatsSchema = z.object({
	methodId: MethodIdSchema,
	ticker: z.string(),
	horizon: z.number().int(),
	signals: z.number().int(),
	opinions: z.number().int(),
	pending: z.number().int(),
	rate: RateSchema,
	byRegime: z.record(RateSchema).default({}),
	/** the same events, judged for this method and for Articles */
	headToHead: z
		.object({ n: z.number().int(), method: z.number(), articles: z.number() })
		.optional(),
	alpha: AlphaSchema.optional(),
	postmortem: z
		.object({
			truePositive: z.number().int(),
			falsePositive: z.number().int(),
			regimeMismatch: z.number().int(),
		})
		.optional(),
});
export type MethodStats = z.infer<typeof MethodStatsSchema>;

export const RegimeSpanSchema = z.object({
	from: IsoDate,
	to: IsoDate,
	regime: RegimeSchema,
	d25: z.number().int(),
});
export type RegimeSpan = z.infer<typeof RegimeSpanSchema>;

export const MethodsSummarySchema = z.object({
	generatedAt: z.string(),
	asOf: IsoDate,
	benchmark: z.string(),
	tickers: z.array(z.string()),
	horizons: z.array(z.number().int()),
	stats: z.array(MethodStatsSchema),
	regime: z.array(RegimeSpanSchema),
	notes: z.array(z.string()).default([]),
});
export type MethodsSummary = z.infer<typeof MethodsSummarySchema>;

type Info = {
	name: { en: string; fr: string };
	short: { en: string; fr: string };
	skill?: string;
	/** glossary term explaining the method */
	term?: string;
};

export const METHOD_INFO: Record<MethodId, Info> = {
	articles: {
		name: { en: "Articles", fr: "Articles" },
		short: {
			en: "What the articles predicted before the event (your technique).",
			fr: "Ce que les articles prévoyaient avant l’événement (ta technique).",
		},
	},
	earnings_score: {
		name: {
			en: "Earnings reaction score",
			fr: "Score de réaction aux résultats",
		},
		short: {
			en: "0-100 score from gap, prior trend, volume and moving averages; grade A or B follows the gap.",
			fr: "Score 0-100 à partir du gap, de la tendance, du volume et des moyennes mobiles ; grade A ou B suit le gap.",
		},
		skill: "earnings-trade-analyzer",
		term: "gap",
	},
	pead: {
		name: { en: "Post-earnings drift", fr: "Dérive post-résultats" },
		short: {
			en: "After an earnings gap of 3% or more, bet the price keeps drifting the same way.",
			fr: "Après un gap de résultats d’au moins 3 %, parier que le cours continue dans le même sens.",
		},
		skill: "pead-screener",
		term: "pead",
	},
	catalyst_quality: {
		name: { en: "Catalyst quality", fr: "Qualité du catalyseur" },
		short: {
			en: "Fixed rule grid (Stockbee episodic pivot): strong catalyst + confirmed price and volume → continuation.",
			fr: "Grille de règles fixe (episodic pivot de Stockbee) : catalyseur fort + prix et volume confirmés → continuation.",
		},
		skill: "stockbee-episodic-pivot-analyzer",
		term: "episodic_pivot",
	},
	news_failure: {
		name: {
			en: "News-reaction failure",
			fr: "Échec de réaction aux nouvelles",
		},
		short: {
			en: "A quarter where the price significantly ignored its good (or bad) news → bet on the opposite.",
			fr: "Un trimestre où le cours a nettement ignoré ses bonnes (ou mauvaises) nouvelles → parier sur l’inverse.",
		},
		skill: "news-reaction-failure-analyzer",
		term: "news_reaction_failure",
	},
	move_cohort: {
		name: {
			en: "Past-move statistics",
			fr: "Statistique des mouvements passés",
		},
		short: {
			en: "What similar earlier moves did next: continuation if at least 58% continued, reversal if at most 42%.",
			fr: "Ce qu’ont fait les mouvements semblables d’avant : continuation si au moins 58 % ont continué, retournement si au plus 42 %.",
		},
		skill: "stockbee-20pct-study",
		term: "cohort",
	},
	analyst_consensus: {
		name: { en: "Analyst consensus", fr: "Consensus des analystes" },
		short: {
			en: "Monthly buy/hold/sell counts: a clear shift of the balance gives the direction.",
			fr: "Comptes mensuels achat/conserver/vendre : un net déplacement du solde donne la direction.",
		},
		term: "analyst_rating",
	},
};

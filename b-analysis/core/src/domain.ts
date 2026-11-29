import { z } from "zod";
import { LocalizedSchema } from "./i18n";

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const IsoDateTime = z.string().datetime({ offset: true });
const Direction = z.enum(["up", "down", "neutral"]);

export const StockSchema = z.object({
	ticker: z.string().min(1),
	fmpSymbol: z.string().min(1),
	name: z.string(),
	exchange: z.string(),
	currency: z.string(),
	timezone: z.string(),
	benchmark: z.string(),
	sectorBenchmark: z.string().optional(),
	groups: z.array(z.string()).default([]),
	lastAnalyzedAt: IsoDateTime.optional(),
	analyzedFrom: IsoDate.optional(),
});
export type Stock = z.infer<typeof StockSchema>;

export const PriceBarSchema = z.object({
	date: IsoDate,
	open: z.number(),
	high: z.number(),
	low: z.number(),
	close: z.number(),
	adjClose: z.number(),
	volume: z.number(),
});
export type PriceBar = z.infer<typeof PriceBarSchema>;
export type PriceSeries = PriceBar[];

export const EVENT_CATEGORIES = [
	"earnings",
	"guidance",
	"product_launch",
	"m_and_a",
	"operational_incident",
	"scandal_governance",
	"legal_regulatory",
	"macro",
	"analyst_action",
	"other_catalyst",
] as const;
export const EventCategorySchema = z.enum(EVENT_CATEGORIES);
export type EventCategory = z.infer<typeof EventCategorySchema>;

export const SOURCE_KINDS = [
	"fmp_news",
	"fmp_press",
	"fmp_article",
	"sec_filing",
	"gdelt",
	"other",
] as const;
export const SourceSchema = z.object({
	url: z.string(),
	publisher: z.string(),
	publishedAt: z.string(),
	title: z.string(),
	language: z.string().optional(),
	kind: z.enum(SOURCE_KINDS).default("other"),
	bodySource: z.enum(["fmp", "publisher", "snippet", "filing"]).optional(),
});
export type Source = z.infer<typeof SourceSchema>;

const Horizons = z.object({ d1: z.number(), d5: z.number(), d20: z.number() });

export const ReactionSchema = z.object({
	sessionDate: IsoDate,
	ret: Horizons,
	abnormal: Horizons,
	car: z.number(),
	zScore: z.number(),
	volumeRatio: z.number(),
	benchmark: z.string(),
});
export type Reaction = z.infer<typeof ReactionSchema>;

export const ExpectationSchema = z.object({
	kind: z.enum(["eps", "revenue", "guidance", "price_target"]),
	expected: z.number(),
	actual: z.number().optional(),
	surprisePct: z.number().optional(),
});
export type Expectation = z.infer<typeof ExpectationSchema>;

export const AnalysisMetaSchema = z.object({
	promptVersion: z.string(),
	inputHash: z.string(),
	model: z.string(),
	at: z.string(),
});

const EventBase = z.object({
	id: z.string(),
	tickers: z.array(z.string()).min(1),
	date: IsoDate,
	timestamp: z.string().optional(),
	category: EventCategorySchema,
	title: LocalizedSchema,
	summary: LocalizedSchema,
	reasoning: LocalizedSchema,
	sources: z.array(SourceSchema),
	expectedImpact: Direction,
	confidence: z.number().min(0).max(1),
	reaction: ReactionSchema.optional(),
	expectations: z.array(ExpectationSchema).default([]),
	confounded: z.boolean().default(false),
	confoundedBy: z.array(z.string()).default([]),
	analysis: AnalysisMetaSchema.optional(),
});
export const EventSchema = EventBase.extend({
	manual: EventBase.partial().optional(),
});
export type Event = z.infer<typeof EventSchema>;

export const VERDICTS = [
	"right",
	"wrong",
	"partly",
	"pending",
	"unscorable",
] as const;
export const VerdictSchema = z.enum(VERDICTS);
export type Verdict = z.infer<typeof VerdictSchema>;

export const OutcomeSchema = z.object({
	measuredAt: IsoDate,
	actual: z.number(),
	changePct: z.number(),
	abnormalPct: z.number(),
	baselineHitRate: z.number(),
});
export type Outcome = z.infer<typeof OutcomeSchema>;

export const PredictionSchema = z.object({
	id: z.string(),
	eventId: z.string().optional(),
	ticker: z.string(),
	source: SourceSchema,
	claim: LocalizedSchema,
	quote: z.string(),
	direction: Direction,
	horizonDays: z.number().int().positive(),
	target: z
		.object({
			metric: z.enum(["price", "eps", "revenue", "other"]),
			value: z.number(),
			currency: z.string().optional(),
		})
		.optional(),
	confidence: z.number().min(0).max(1),
	outcome: OutcomeSchema.optional(),
	verdict: VerdictSchema,
});
export type Prediction = z.infer<typeof PredictionSchema>;

export const TrendSchema = z.object({
	id: z.string(),
	ticker: z.string(),
	start: IsoDate,
	end: IsoDate,
	direction: z.enum(["up", "down"]),
	changePct: z.number(),
	maxDrawdownPct: z.number(),
	drivers: z.array(z.string()),
	reason: LocalizedSchema,
});
export type Trend = z.infer<typeof TrendSchema>;

export const SharedTrendSchema = z.object({
	trendIds: z.array(z.string()),
	start: IsoDate,
	end: IsoDate,
	direction: z.enum(["up", "down"]),
	commonReason: LocalizedSchema,
	eventIds: z.array(z.string()),
});
export type SharedTrend = z.infer<typeof SharedTrendSchema>;

export const GroupRefSchema = z.object({
	id: z.string().regex(/^[a-z0-9-]+$/),
	name: LocalizedSchema,
	members: z.array(z.string()),
});
export type GroupRef = z.infer<typeof GroupRefSchema>;

export const GroupSchema = GroupRefSchema.extend({
	sharedTrends: z.array(SharedTrendSchema).default([]),
});
export type Group = z.infer<typeof GroupSchema>;

export const DictionaryIndexSchema = z.object({
	version: z.literal(1),
	stocks: z.array(StockSchema),
	groups: z.array(GroupRefSchema),
});
export type DictionaryIndex = z.infer<typeof DictionaryIndexSchema>;

export const YearFileSchema = z.object({
	ticker: z.string(),
	year: z.number().int(),
	events: z.array(EventSchema),
	predictions: z.array(PredictionSchema),
});
export type YearFile = z.infer<typeof YearFileSchema>;

export const PricePointSchema = z.object({
	date: IsoDate,
	close: z.number(),
	volume: z.number(),
	benchmark: z.number().optional(),
});
export const PricesFileSchema = z.object({
	ticker: z.string(),
	benchmark: z.string(),
	currency: z.string(),
	points: z.array(PricePointSchema),
});
export type PricesFile = z.infer<typeof PricesFileSchema>;

export const RunLogSchema = z.object({
	ticker: z.string(),
	at: z.string(),
	from: IsoDate,
	to: IsoDate,
	moves: z.number(),
	events: z.object({ added: z.number(), updated: z.number() }),
	predictions: z.object({
		added: z.number(),
		updated: z.number(),
		scored: z.number(),
	}),
	llmCalls: z.number(),
	llmCacheHits: z.number(),
	fmpCalls: z.number(),
	warnings: z.array(z.string()),
});
export type RunLog = z.infer<typeof RunLogSchema>;

export const applyManual = (e: Event): Event =>
	e.manual ? { ...e, ...e.manual, manual: e.manual } : e;

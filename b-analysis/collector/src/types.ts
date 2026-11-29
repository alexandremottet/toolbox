import type {
	EventCategory,
	PriceBar,
	Source,
	Stock,
} from "@toolbox/b-analysis-core";
import type {
	FmpClient,
	FmpEarning,
	FmpEstimate,
	FmpGrade,
	FmpPriceTarget,
	FmpSplit,
} from "@toolbox/b-analysis-fmp";

export type DateWindow = { from: string; to: string };

export type SourceId =
	| "fmp_news"
	| "fmp_press"
	| "fmp_article"
	| "sec_filing"
	| "gdelt";

export type BodySource = "fmp" | "publisher" | "snippet" | "filing";
export type BodyStatus = "ok" | "paywall" | "blocked" | "error" | "skipped";

export type RawArticle = {
	url: string;
	title: string;
	publisher: string;
	publishedAt: string;
	text?: string;
	snippet?: string;
	kind: SourceId;
	language?: string;
	form?: string;
	items?: string[];
	categoryHint?: EventCategory;
};

export interface NewsSource {
	id: SourceId;
	available(stock: Stock): Promise<boolean>;
	list(stock: Stock, from: string, to: string): Promise<RawArticle[]>;
	unavailableReason?: string;
}

export type Article = Source & {
	id: string;
	snippet: string;
	body?: string;
	bodyStatus: BodyStatus;
	bodySource: BodySource;
	duplicates: string[];
	form?: string;
	items?: string[];
	categoryHint?: EventCategory;
};

export type QualityReport = {
	errors: string[];
	warnings: string[];
	stats: {
		tradingDays: number;
		missingDays: number;
		duplicateDates: number;
		articles: number;
		withBody: number;
		bodyShare: number;
	};
};

export type MacroDate = { date: string; label: string };

export type Bundle = {
	stock: Stock;
	range: DateWindow;
	prices: PriceBar[];
	market: PriceBar[];
	sector?: PriceBar[];
	splits: FmpSplit[];
	news: Article[];
	earnings: FmpEarning[];
	estimates: FmpEstimate[];
	priceTargets: FmpPriceTarget[];
	grades: FmpGrade[];
	macro: MacroDate[];
	quality: QualityReport;
	warnings: string[];
	needsWindows: boolean;
};

export type ArticleBodyMode = "fmp-only" | "auto" | "always";

export type CollectDeps = {
	fmp: FmpClient;
	cacheDir: string;
	offline?: boolean;
	articleBody?: ArticleBodyMode;
	minFmpWords?: number;
	secUserAgent?: string;
	windows?: DateWindow[];
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	now?: () => Date;
	maxBodyFetches?: number;
};

export type StockRef = Stock & { cik?: string; newsQuery?: string };

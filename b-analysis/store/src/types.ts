import type {
	DictionaryIndex,
	Event,
	Group,
	Localized,
	MethodsSummary,
	Prediction,
	PricesFile,
	RunLog,
	SharedTrend,
	SignalsFile,
	Stock,
	Trend,
} from "@toolbox/b-analysis-core";

export interface DateRange {
	from?: string;
	to?: string;
}

export interface UpsertResult {
	added: number;
	updated: number;
}

export interface GroupInput {
	id: string;
	name: Localized;
	members: string[];
}

export interface DictionaryReader {
	index(): Promise<DictionaryIndex>;
	stock(ticker: string): Promise<Stock | undefined>;
	events(ticker: string, range?: DateRange): Promise<Event[]>;
	event(id: string): Promise<Event | undefined>;
	predictions(ticker: string, range?: DateRange): Promise<Prediction[]>;
	trends(ticker: string): Promise<Trend[]>;
	group(id: string): Promise<Group | undefined>;
	prices(ticker: string): Promise<PricesFile | undefined>;
	runs(): Promise<RunLog[]>;
	signals(ticker: string): Promise<SignalsFile | undefined>;
	methods(): Promise<MethodsSummary | undefined>;
}

export interface DictionaryWriter extends DictionaryReader {
	upsertStock(stock: Stock): Promise<void>;
	upsertEvents(ticker: string, events: Event[]): Promise<UpsertResult>;
	upsertPredictions(
		ticker: string,
		predictions: Prediction[],
	): Promise<UpsertResult>;
	replaceTrends(ticker: string, trends: Trend[]): Promise<void>;
	upsertGroup(group: GroupInput): Promise<void>;
	setSharedTrends(groupId: string, shared: SharedTrend[]): Promise<void>;
	removeFromGroup(groupId: string, ticker: string): Promise<void>;
	writePrices(prices: PricesFile): Promise<void>;
	appendRun(run: RunLog): Promise<void>;
	writeSignals(file: SignalsFile): Promise<void>;
	writeMethods(summary: MethodsSummary): Promise<void>;
}

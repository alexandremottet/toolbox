import type {
	Article,
	Bundle,
	DateWindow,
} from "@toolbox/b-analysis-collector";
import type { PriceBar, Stock } from "@toolbox/b-analysis-core";
import { addCalendarDays } from "@toolbox/b-analysis-quant";

const prng = (seed: number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const gaussian = (rand: () => number) => () =>
	Math.sqrt(-2 * Math.log(Math.max(rand(), Number.EPSILON))) *
	Math.cos(2 * Math.PI * rand());

const isWeekend = (d: string) => {
	const day = new Date(`${d}T12:00:00Z`).getUTCDay();
	return day === 0 || day === 6;
};

const weekdays = (from: string, to: string): string[] => {
	const out: string[] = [];
	for (let d = from; d <= to; d = addCalendarDays(d, 1))
		if (!isWeekend(d)) out.push(d);
	return out;
};

const SHOCKS: Record<string, number> = {
	"2024-11-21": 0.09,
	"2025-01-27": -0.1,
};
const drift = (d: string) =>
	d >= "2024-09-03" && d <= "2024-11-15"
		? 0.006
		: d >= "2024-12-20" && d <= "2025-02-14"
			? -0.005
			: 0;

const series = () => {
	const dates = weekdays("2023-06-01", "2025-03-14");
	const z = gaussian(prng(7));
	const market: PriceBar[] = [];
	const stock: PriceBar[] = [];
	let pm = 400;
	let ps = 40;
	for (const [i, date] of dates.entries()) {
		const rm = i === 0 ? 0 : 0.0004 + 0.008 * z();
		const rs =
			i === 0 ? 0 : 1.4 * rm + 0.006 * z() + drift(date) + (SHOCKS[date] ?? 0);
		const om = pm;
		const os = ps;
		pm *= 1 + rm;
		ps *= 1 + rs;
		const bar = (open: number, close: number, volume: number): PriceBar => ({
			date,
			open,
			high: Math.max(open, close),
			low: Math.min(open, close),
			close,
			adjClose: close,
			volume,
		});
		market.push(bar(om, pm, 80_000_000));
		stock.push(bar(os, ps, SHOCKS[date] ? 3_000_000 : 1_000_000));
	}
	return { market, stock };
};

export const NVDA: Stock = {
	ticker: "NVDA",
	fmpSymbol: "NVDA",
	name: "NVIDIA Corp",
	exchange: "NASDAQ",
	currency: "USD",
	timezone: "America/New_York",
	benchmark: "SPY",
	groups: [],
};

export const RANGE: DateWindow = { from: "2024-09-02", to: "2025-03-14" };
export const AS_OF = "2025-03-14";

type ArticleInput = Pick<
	Article,
	"url" | "title" | "publisher" | "publishedAt" | "kind"
> &
	Partial<Article>;

const article = (a: ArticleInput): Article => ({
	id: `ar_${a.url.length}_${a.publishedAt.slice(0, 10)}`,
	snippet: a.title,
	bodyStatus: a.body ? "ok" : "skipped",
	bodySource: a.kind === "sec_filing" ? "filing" : a.body ? "fmp" : "snippet",
	duplicates: [],
	language: "en",
	...a,
});

export const URLS = {
	preview: "https://www.fool.com/investing/nvda-earnings-preview",
	results:
		"https://www.sec.gov/Archives/edgar/data/1045810/000104581024000300/q3fy25pr.htm",
	jump: "https://www.reuters.com/technology/nvidia-shares-jump",
	after: "https://www.cnbc.com/2024/11/22/nvidia-after-earnings.html",
	cfo: "https://www.sec.gov/Archives/edgar/data/1045810/000104581024000310/cfo.htm",
	january: "https://www.barrons.com/articles/nvidia-january",
	deepseek: "https://www.bloomberg.com/news/nvidia-deepseek",
	results2:
		"https://www.sec.gov/Archives/edgar/data/1045810/000104581025000020/q4fy25pr.htm",
	march: "https://www.wsj.com/articles/nvidia-march",
	gdelt: "https://www.marketwatch.com/story/nvidia-gdelt",
} as const;

const news = (): Article[] => [
	article({
		url: URLS.preview,
		title: "Nvidia earnings preview",
		publisher: "The Motley Fool",
		publishedAt: "2024-11-10T15:00:00Z",
		kind: "fmp_article",
		body: "Nvidia reports on November 20. We expect the shares will rise over the next quarter as data-center demand keeps growing. Past results were strong.",
	}),
	article({
		url: URLS.results,
		title: "NVIDIA Corp 8-K: Results of Operations and Financial Condition",
		publisher: "SEC EDGAR",
		publishedAt: "2024-11-20T21:20:00Z",
		kind: "sec_filing",
		form: "8-K",
		items: ["2.02", "9.01"],
		categoryHint: "earnings",
		body: "NVIDIA announces financial results for the third quarter of fiscal 2025. Revenue of $35.1 billion, up 94% from a year ago.",
	}),
	article({
		url: URLS.jump,
		title: "Nvidia shares jump after record quarter",
		publisher: "Reuters",
		publishedAt: "2024-11-21T14:00:00Z",
		kind: "fmp_article",
		body: "Shares of Nvidia jumped 9% on Thursday after revenue beat estimates.",
	}),
	article({
		url: URLS.after,
		title: "What next for Nvidia",
		publisher: "CNBC",
		publishedAt: "2024-11-22T15:00:00Z",
		kind: "fmp_article",
		body: "Analysts say Nvidia will rise further next year.",
	}),
	article({
		url: URLS.cfo,
		title: "NVIDIA Corp 8-K: Departure or Appointment of Directors or Officers",
		publisher: "SEC EDGAR",
		publishedAt: "2024-12-17T22:00:00Z",
		kind: "sec_filing",
		form: "8-K",
		items: ["5.02"],
		categoryHint: "scandal_governance",
		body: "NVIDIA announces a transition of its chief financial officer.",
	}),
	article({
		url: URLS.january,
		title: "Nvidia into the new year",
		publisher: "Barron's",
		publishedAt: "2025-01-15T15:00:00Z",
		kind: "fmp_article",
		body: "Nvidia stock should outperform this quarter.",
	}),
	article({
		url: URLS.deepseek,
		title: "Nvidia plunges as DeepSeek rattles AI trade",
		publisher: "Bloomberg",
		publishedAt: "2025-01-27T15:00:00Z",
		kind: "fmp_article",
		body: "Nvidia shares will fall further as cheaper AI models cut demand, analysts warn.",
	}),
	article({
		url: URLS.results2,
		title: "NVIDIA Corp 8-K: Results of Operations and Financial Condition",
		publisher: "SEC EDGAR",
		publishedAt: "2025-02-26T21:20:00Z",
		kind: "sec_filing",
		form: "8-K",
		items: ["2.02", "9.01"],
		categoryHint: "earnings",
		body: "NVIDIA announces financial results for the fourth quarter of fiscal 2025.",
	}),
	article({
		url: URLS.march,
		title: "Nvidia ahead of GTC",
		publisher: "WSJ",
		publishedAt: "2025-03-05T15:00:00Z",
		kind: "fmp_article",
		body: "Nvidia will rise after the GTC conference.",
	}),
];

const gdelt = (): Article =>
	article({
		url: URLS.gdelt,
		title: "Nvidia stock rallies on results",
		publisher: "marketwatch.com",
		publishedAt: "2024-11-21T18:00:00Z",
		kind: "gdelt",
	});

export const earnings = (): Bundle["earnings"] => [
	{
		symbol: "NVDA",
		date: "2024-11-20",
		epsActual: 0.81,
		epsEstimated: 0.75,
		revenueActual: 35_082_000_000,
		revenueEstimated: 33_125_000_000,
	},
	{
		symbol: "NVDA",
		date: "2025-02-26",
		epsActual: 0.89,
		epsEstimated: 0.84,
		revenueActual: 39_331_000_000,
		revenueEstimated: 38_050_000_000,
	},
	{
		symbol: "NVDA",
		date: "2025-05-28",
		epsActual: null,
		epsEstimated: 0.93,
		revenueActual: null,
		revenueEstimated: 43_000_000_000,
	},
];

export const nvdaBundle = (windows?: DateWindow[]): Bundle => {
	const { market, stock } = series();
	const base = news();
	const items = windows ? [...base, gdelt()] : base;
	return {
		stock: NVDA,
		range: RANGE,
		prices: stock,
		market,
		splits: [],
		news: items.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)),
		earnings: earnings(),
		estimates: [],
		priceTargets: [],
		grades: [],
		macro: [],
		quality: {
			errors: [],
			warnings: [],
			stats: {
				tradingDays: stock.length,
				missingDays: 0,
				duplicateDates: 0,
				articles: items.length,
				withBody: items.filter((a) => a.body).length,
				bodyShare: 1,
			},
		},
		warnings: [],
		needsWindows: windows === undefined,
		...{ fmpCalls: 3 },
	};
};

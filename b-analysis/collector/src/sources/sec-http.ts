import { createGate } from "../gate";
import type { Net } from "../net";
import { getJson, getText } from "./http";

export const TICKERS_URL = "https://www.sec.gov/files/company_tickers.json";
export const SUBMISSIONS_BASE = "https://data.sec.gov/submissions";
export const ARCHIVES_BASE = "https://www.sec.gov/Archives/edgar/data";

export type SecHttp = {
	json(url: string): Promise<unknown>;
	text(url: string): Promise<string>;
};

// SEC allows 10 req/s; stay well under it.
export const createSecHttp = (net: Net, userAgent: string): SecHttp => {
	const opts = {
		gate: createGate(4, 250, net),
		headers: { "User-Agent": userAgent, "Accept-Encoding": "gzip, deflate" },
		retries: 3,
		retryDelayMs: (attempt: number) => 1000 * 2 ** (attempt - 1),
	};
	return {
		json: (url) => getJson(net, url, opts),
		text: (url) => getText(net, url, opts),
	};
};

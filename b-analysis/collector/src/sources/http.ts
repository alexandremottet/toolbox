import type { Gate } from "../gate";
import { HttpStatusError, type Net } from "../net";

export type GetOptions = {
	gate: Gate;
	headers: Record<string, string>;
	retries: number;
	retryDelayMs: (attempt: number) => number;
};

const retryable = (status: number) => status === 429 || status >= 500;

export const getText = async (
	net: Net,
	url: string,
	o: GetOptions,
): Promise<string> => {
	for (let attempt = 1; ; attempt++) {
		let res: Response;
		try {
			res = await o.gate(() => net.fetch(url, { headers: o.headers }));
		} catch (e) {
			if (attempt > o.retries) throw e;
			await net.sleep(o.retryDelayMs(attempt));
			continue;
		}
		const body = await res.text();
		if (res.ok) return body;
		if (retryable(res.status) && attempt <= o.retries) {
			await net.sleep(o.retryDelayMs(attempt));
			continue;
		}
		throw new HttpStatusError(url, res.status, body);
	}
};

export const getJson = async (
	net: Net,
	url: string,
	o: GetOptions,
): Promise<unknown> => {
	const body = await getText(net, url, o);
	try {
		return JSON.parse(body);
	} catch {
		throw new Error(`not JSON from ${url}: ${body.slice(0, 120).trim()}`);
	}
};

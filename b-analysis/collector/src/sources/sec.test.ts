import { describe, expect, it } from "vitest";
import {
	ASML,
	NVDA,
	SEC_UA,
	fakeClock,
	fakeFetch,
	fixture,
	fixtureJson,
	tempDir,
} from "../__fixtures__/fake";
import { createNet } from "../net";
import { resolveCik } from "./cik";
import { createSecSource, secItemCategory } from "./sec";
import { createSecHttp } from "./sec-http";

const NVDA_FOLDER = "/Archives/edgar/data/1045810/000104581025000228";

const secRoute = (url: URL) => {
	if (url.href === "https://data.sec.gov/submissions/CIK0001045810.json")
		return { body: fixtureJson("sec-submissions-NVDA.json") };
	if (url.href === "https://data.sec.gov/submissions/CIK0000937966.json")
		return { body: fixtureJson("sec-submissions-ASML.json") };
	if (url.pathname === `${NVDA_FOLDER}/nvda-20251119.htm`)
		return { body: fixture("sec-8k-cover.synthetic.htm") };
	if (url.pathname === `${NVDA_FOLDER}/index.json`)
		return { body: fixtureJson("sec-filing-index.synthetic.json") };
	if (url.pathname === `${NVDA_FOLDER}/nvda-ex99_1.htm`)
		return { body: fixture("sec-ex99.synthetic.htm") };
	if (url.href === "https://www.sec.gov/files/company_tickers.json")
		return {
			body: {
				"0": { cik_str: 789019, ticker: "MSFT", title: "MICROSOFT CORP" },
			},
		};
	return undefined;
};

const setup = async (windows?: { from: string; to: string }[]) => {
	const { fetch, calls } = fakeFetch(secRoute);
	const net = createNet({
		cacheDir: await tempDir(),
		fetch,
		...fakeClock("2026-01-10T00:00:00Z"),
	});
	return {
		net,
		calls,
		src: createSecSource({ net, userAgent: SEC_UA, windows }),
	};
};

describe("SEC source", () => {
	it("lists 8-K filings in range with items, form and the acceptance timestamp, without bodies", async () => {
		const { src, calls } = await setup();
		expect(await src.available(NVDA)).toBe(true);
		const rows = await src.list(NVDA, "2023-01-01", "2023-12-31");
		expect(rows.map((r) => r.publishedAt)).toEqual([
			"2023-02-22T21:52:26.000Z",
			"2023-03-08T21:12:15.000Z",
			"2023-05-24T20:22:18.000Z",
			"2023-06-27T21:11:03.000Z",
			"2023-07-24T20:35:01.000Z",
			"2023-08-23T20:21:42.000Z",
		]);
		const may = rows[2];
		expect(may).toMatchObject({
			kind: "sec_filing",
			form: "8-K",
			items: ["2.02", "9.01"],
			categoryHint: "earnings",
			url: "https://www.sec.gov/Archives/edgar/data/1045810/000104581023000087/nvda-20230524.htm",
		});
		expect(may?.title).toBe(
			"NVIDIA CORP 8-K: Results of Operations and Financial Condition",
		);
		expect(rows.every((r) => r.text === undefined)).toBe(true);
		expect(calls).toHaveLength(1);
		expect(calls[0]?.headers.get("user-agent")).toBe(SEC_UA);
	});

	it("reads the EX-99 press release for filings inside an event window", async () => {
		const { src, calls } = await setup([
			{ from: "2025-11-18", to: "2025-11-21" },
		]);
		const rows = await src.list(NVDA, "2025-11-01", "2025-11-30");
		expect(rows).toHaveLength(1);
		expect(rows[0]?.text).toContain(
			"NVIDIA Announces Financial Results for Third Quarter Fiscal 2026",
		);
		expect(rows[0]?.text?.split(" ").length).toBeLessThanOrEqual(3000);
		expect(calls.map((c) => c.url.pathname.split("/").pop())).toEqual([
			"CIK0001045810.json",
			"nvda-20251119.htm",
			"index.json",
			"nvda-ex99_1.htm",
		]);
		await src.list(NVDA, "2025-11-01", "2025-11-30");
		expect(calls).toHaveLength(4);
	});

	it("keeps 6-K filings for foreign issuers", async () => {
		const { src } = await setup();
		const rows = await src.list(ASML, "2023-01-01", "2023-12-31");
		expect(rows.map((r) => r.form)).toEqual([
			"6-K",
			"6-K",
			"6-K",
			"6-K",
			"6-K",
			"6-K",
		]);
		expect(rows[0]?.url).toBe(
			"https://www.sec.gov/Archives/edgar/data/937966/000093796623000003/form6-kquarterlyfilings.htm",
		);
	});

	it("is unavailable without SEC_USER_AGENT", async () => {
		const { fetch, calls } = fakeFetch(secRoute);
		const src = createSecSource({
			net: createNet({ cacheDir: await tempDir(), fetch }),
		});
		expect(await src.available(NVDA)).toBe(false);
		expect(src.unavailableReason).toContain("SEC_USER_AGENT");
		expect(calls).toHaveLength(0);
	});

	it("resolves unknown tickers through company_tickers.json, cached", async () => {
		const { fetch, calls } = fakeFetch(secRoute);
		const net = createNet({
			cacheDir: await tempDir(),
			fetch,
			...fakeClock("2026-01-10T00:00:00Z"),
		});
		const http = createSecHttp(net, SEC_UA);
		const msft = { ...NVDA, ticker: "MSFT", fmpSymbol: "MSFT" };
		expect(await resolveCik(msft, net, http)).toBe("0000789019");
		expect(await resolveCik(msft, net, http)).toBe("0000789019");
		expect(await resolveCik(NVDA, net, http)).toBe("0001045810");
		expect(calls).toHaveLength(1);
	});

	it("maps item codes to categories", () => {
		expect(secItemCategory(["5.02", "9.01"])).toBe("scandal_governance");
		expect(secItemCategory(["1.01"])).toBe("m_and_a");
		expect(secItemCategory(["9.01"])).toBeUndefined();
	});
});

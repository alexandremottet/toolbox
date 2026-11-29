# T02: `@bana/fmp`: typed FMP client with a permanent cache

## Goal
The only package that talks to Financial Modeling Prep. Every response is cached on disk, so data is fetched only once (PLAN.md 2.11).

Deps: `@bana/core`, `zod`, `p-limit`. Uses global `fetch` (Node 22).

## Public API
```ts
createFmpClient(opts: { apiKey?: string; cacheDir: string; offline?: boolean;
                        maxPerMinute?: number; fetch?: typeof fetch; now?: () => Date }): FmpClient

interface FmpClient {
  profile(symbol: string): Promise<FmpProfile>
  dailyPrices(symbol: string, from: string, to: string): Promise<PriceBar[]>  // dividend+split adjusted
  splits(symbol: string): Promise<FmpSplit[]>
  stockNews(symbol: string, from: string, to: string): Promise<FmpNews[]>     // paginates internally
  pressReleases(symbol: string, from: string, to: string): Promise<FmpNews[]>      // full text
  fmpArticles(from: string, to: string): Promise<FmpArticle[]>                     // FMP's own articles (full content, HTML), filtered by tickers field
  earnings(symbol: string): Promise<FmpEarning[]>        // date, epsActual, epsEstimated, revenueActual, revenueEstimated, time (bmo/amc)
  analystEstimates(symbol: string, period: 'annual' | 'quarter'): Promise<FmpEstimate[]>
  priceTargetNews(symbol: string): Promise<FmpPriceTarget[]>
  gradesHistorical(symbol: string): Promise<FmpGrade[]>
  economicCalendar(from: string, to: string): Promise<FmpEconEvent[]>   // CPI, FOMC... for confounding
}
```

Endpoints: use the `/stable/` API (`https://financialmodelingprep.com/stable/...`). Expected endpoint names (**verify each one against the FMP docs, and check what the account's plan returns, before coding**): `profile`, `historical-price-eod/dividend-adjusted`, `splits`, `news/stock`, `news/press-releases`, `fmp-articles`, `earnings`, `analyst-estimates`, `price-target-news`, `grades-historical`, `economic-calendar`. If one doesn't exist or isn't on the plan, report it rather than working around it.

Every response is parsed with a zod schema in `src/schemas/`. Unknown fields are allowed (`.passthrough()`); missing required fields throw an `FmpSchemaError` with the endpoint and the first bad row.

## Cache
```
$DATA_PATH/cache/fmp/<endpoint>/<symbol|_>/<key>.json
{ "fetchedAt": "...", "url": "<url without apikey>", "params": {...}, "data": <raw response> }
```
- `key` = readable when possible (`2021-01-01_2021-12-31`), else a sha1 of the sorted params.
- **Date-range endpoints are cached by calendar year chunks.** A request for 2020-03-01..2022-06-30 reads/fetches the 2020, 2021 and 2022 chunks and slices them. A chunk whose year has ended is immutable. The current year's chunk has a 12h TTL.
- Non-ranged endpoints (profile, earnings, estimates, grades, splits): 7 day TTL.
- `offline: true` → a miss throws `FmpCacheMissError` and makes no network call.
- The API key is never written to disk or into logs.
- Writes are atomic (write to `.tmp`, then rename).

## Network behaviour
- Rate limit with `p-limit` + a token bucket (`maxPerMinute`, default 300 Starter / configurable).
- Retries: 3 tries with exponential backoff on 429 and 5xx; no retry on 4xx other than 429.
- 401/403 → `FmpAuthError` with a message that says which endpoint the plan refused.

## Tests (fixtures, no network)
- A fake `fetch` proves: the second call for the same range makes no request; a range across 3 years reads 3 chunks; the current-year chunk refreshes after the TTL; offline + miss throws; the API key never appears in cache files.
- Each schema parses its fixture.
- Retry: 429 then 200 succeeds; 404 fails immediately.

# Addendum: FMP free plan and free news sources (2026-11-19)

The user starts on the **FMP free plan: 250 calls/day**. The key was tested on 2026-11-19. This addendum overrides the briefs where they differ.

## What the free key returns (`/stable/`)
| Endpoint | Free? | Notes |
|---|---|---|
| `profile?symbol=AAPL|NVDA|ASML` | yes | `ASML.AS` → 402 |
| `historical-price-eod/dividend-adjusted?symbol=…&from&to` | yes for US stocks and `SPY` | fields `symbol,date,adjOpen,adjHigh,adjLow,adjClose,volume`; history back to 2015 at least; newest first |
| `historical-price-eod/full?symbol=^GSPC` | yes | fields `open,high,low,close,volume,change,changePercent,vwap`; `^SOX`, `^AEX`, `QQQ`, `SOXX` → 402 |
| `splits?symbol=` | yes | `date,numerator,denominator,splitType` |
| `grades-historical?symbol=` | yes | monthly counts `analystRatingsStrongBuy/Buy/Hold/Sell/StrongSell` |
| `analyst-estimates?symbol=&period=annual` | yes | |
| `earnings?symbol=` | **limit ≤ 5** | `date,epsActual,epsEstimated,revenueActual,revenueEstimated,lastUpdated`, includes future rows |
| `fmp-articles?page=&limit=` | yes | all tickers mixed, ~50/day; fields `title,date,content(HTML),tickers("NASDAQ:NVDA"),image,link,author,site`; page 200 ≈ 1 year back |
| `news/stock`, `news/press-releases`, `price-target-news`, `economic-calendar` | **402** | keep the code paths, they activate on a paid plan |

A 402 response body starts with `Restricted Endpoint` or `Premium Query Parameter`. Map it to `FmpPlanError { endpoint, symbol? }`. It is **not retried**, and it is cached as a negative entry for 7 days so we don't spend calls re-asking.

## Call budget (250/day)
- `FmpClient` keeps a persistent counter in `cache/fmp/_budget.json` (`{ date (UTC), calls }`). At the limit it throws `FmpBudgetError`, and the CLI stops cleanly. The next run resumes from the cache.
- **Prices: one call for the whole range**, then split the response into year chunks in the cache (instead of one call per year). Past years are immutable.
- fmp-articles: crawl pages once into `cache/fmp/fmp-articles/page-<n>.json`. Pages shift as new articles arrive, so index articles by `link` in `cache/fmp/fmp-articles/index.json` (`link → {date, tickers, title}`), and stop crawling backwards once the oldest date < `from`. `fmpArticles(symbol, from, to)` then reads from the index.

## Defaults on free
| ticker | fmpSymbol | benchmark | sector | currency |
|---|---|---|---|---|
| AAPL | AAPL | SPY | – | USD |
| NVDA | NVDA | SPY | – | USD |
| ASML | ASML (Nasdaq) | SPY | – | USD |
The user wants `ASML.AS` once on Premium. `bana add` picks it if `profile` succeeds, otherwise the Nasdaq listing, and says so.

## Free news sources (user's choice), `packages/collector/src/sources/`
All sources implement one interface:
```ts
interface NewsSource {
  id: 'fmp_news' | 'fmp_press' | 'fmp_article' | 'sec_filing' | 'gdelt'
  available(stock: Stock): Promise<boolean>
  list(stock: Stock, from: string, to: string): Promise<RawArticle[]>   // cached
}
RawArticle = { url; title; publisher; publishedAt (ISO datetime with offset); text?; snippet?; kind; language? }
```
1. **SEC EDGAR filings** (`sec_filing`). These are the official "what happened" for US-listed companies.
   - `https://data.sec.gov/submissions/CIK##########.json` (10-digit, zero-padded CIK; NVDA 0001045810, AAPL 0000320193, ASML 0000937966). `filings.recent` holds parallel arrays `form, filingDate, acceptanceDateTime, accessionNumber, primaryDocument, items`. Older filings are in `filings.files[]`, which are extra JSONs to fetch only when `from` is older than `recent`.
   - Keep 8-K (US) and 6-K (foreign issuers, ASML). Document URL: `https://www.sec.gov/Archives/edgar/data/<cik without zeros>/<accession without dashes>/<primaryDocument>`.
   - 8-K item codes give the category for free: 2.02 results → earnings; 1.01/2.01 → m_and_a; 5.02 → scandal_governance (officer changes); 8.01 → other; 7.01 → guidance/other. Keep `items` on the article.
   - **SEC rules: a `User-Agent` with a contact is required** → the env `SEC_USER_AGENT` (e.g. "b-analysis your@email"). Without it the source is disabled with a warning. Max 10 req/s; use 4.
   - `acceptanceDateTime` is the precise timestamp (UTC) → feeds `reactionSession` (after-close filings react the next day).
   - Fetch the primary document HTML only for filings in event windows; extract text with linkedom (strip tags; first ~3,000 words). 6-K press releases are often in an exhibit: if the primary doc is < 300 words, take the first `ex99` exhibit from the filing index `https://www.sec.gov/Archives/edgar/data/<cik>/<acc>/index.json`.
2. **GDELT DOC 2.0** (`gdelt`): world news headlines with URL, date and domain, free, history from 2017.
   - `https://api.gdeltproject.org/api/v2/doc/doc?query=<q>&mode=artlist&format=json&maxrecords=250&sort=hybridrel&startdatetime=YYYYMMDDHHMMSS&enddatetime=…`
   - Query: `("Nvidia" OR "NVDA") sourcelang:english`. For ASML: `"ASML"`. For AAPL: `("Apple Inc" OR "AAPL" OR "Tim Cook" OR iPhone)`. Stored per stock as `newsQuery`.
   - **Strict limit: 1 request every 5 seconds** (429 otherwise; the 429 body is plain text). Retry after 10s, max 3 times.
   - Query **only the event windows** (for example [session-3d, session+2d] for each move), not the whole 5 years. Cache per (query, window).
   - It returns no body: `snippet` = title. The body comes from the publisher page per `BANA_ARTICLE_BODY` (auto: fetch for event-window articles).
   - Fields: `url, title, seendate ("20230525T001500Z"), domain, language, sourcecountry`.
3. **FMP articles** (`fmp_article`): full HTML content, `bodySource: 'fmp'`.
4. `fmp_news` / `fmp_press`: implemented, but `available()` is false on free (402 cached).

`collect()` merges every available source, then de-duplicates (T06 step 3) across sources.

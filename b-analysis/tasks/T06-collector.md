# T06: `@bana/collector`: gather everything one stock needs

## Goal
For a stock and a date range, produce a clean, de-duplicated, quality-checked **bundle** of prices, news, articles, earnings and macro dates. The analyzer works only from this bundle. Everything is cached (FMP through `@bana/fmp`, article bodies here).

Deps: `@bana/core`, `@bana/fmp`, `@mozilla/readability`, `linkedom`, `p-limit`.

## Public API
```ts
collect(stock: Stock, range: { from: string; to: string }, deps: { fmp: FmpClient; cacheDir: string; offline?: boolean }): Promise<Bundle>

Bundle = {
  stock: Stock
  prices: PriceBar[]; market: PriceBar[]; sector?: PriceBar[]
  news: Article[]                    // de-duplicated
  earnings: FmpEarning[]; estimates: FmpEstimate[]; priceTargets: FmpPriceTarget[]; grades: FmpGrade[]
  macro: { date: string; label: string }[]     // FOMC, CPI, NFP… (US); ECB (EUR stocks)
  quality: QualityReport
}

Article = Source & { id: string; snippet: string; body?: string; bodyStatus: 'ok' | 'paywall' | 'blocked' | 'error' | 'skipped'; bodySource: 'fmp' | 'publisher' | 'snippet'; duplicates: string[] }
```

## Steps
1. **Prices.** Stock, benchmark and sector benchmark, adjusted. Fetch 1 year before `from`, because the market model needs an estimation window (T04).
2. **News + press releases** for the range.
3. **De-duplicate.** Normalise titles (lowercase, strip punctuation and publisher suffixes), then group by Jaccard similarity of title tokens ≥ 0.8 within 48h. Keep the earliest or the most reputable copy as the main one, and list the others in `duplicates`.
4. **Article bodies, configurable** (`BANA_ARTICLE_BODY`, CLI `--article-body`):
   - `fmp-only`: never fetch publisher sites. Use only what FMP returns (news title + text snippet, full press releases, FMP's own articles). Fastest, no scraping.
   - `auto` (default): use the FMP text when it is good enough (≥ `BANA_MIN_FMP_WORDS`, default 150 words, and not truncated with "..."). Only fetch the publisher page when the FMP text is too short **and** the article is inside an event window.
   - `always`: fetch every relevant publisher page.
   `Article.bodySource: 'fmp' | 'publisher' | 'snippet'` records what the analyzer actually read, and the UI shows it on each source.

   When a publisher page is fetched: fetch only the articles the analyzer will need: those within the event windows of detected moves, plus every article that may hold a prediction. That is `relevantArticles(news, moves)`, computed by the caller and passed as an option; default: all.
   - Cache: `$DATA_PATH/cache/articles/<sha1(url)>.json` `{ url, fetchedAt, status, html?, text? }`. Never re-fetch an entry with `ok`, `paywall` or `blocked` status.
   - Polite fetching: max 2 concurrent requests per host, 1 req/s per host, a real `User-Agent` naming the tool (no personal data), and respect for `robots.txt` (cache it per host).
   - Extract with Readability. If the text is < 500 chars or a known paywall marker is found, the status is `paywall` and the analyzer uses the FMP snippet.
5. **Earnings, estimates, price targets, grades.**
6. **Macro calendar** (high-impact events only).
7. **Quality report** (inspired by the data-quality-checker skill): missing trading days, duplicated dates, |daily return| > 40% (likely bad adjustment), adjClose ≤ 0, news dated in the future or before the company existed, and the share of articles with a body. `quality.errors` stops the pipeline; `quality.warnings` are only reported.

## Tests (fixtures, fake fetch)
- Dedupe groups 5 syndicated copies of a Reuters story into one.
- A second `collect` with the same inputs makes zero network calls.
- The robots.txt disallow is respected.
- The quality report flags a planted bad price.

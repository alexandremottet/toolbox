# T08: `apps/web`: the website

## Goal
A Vite + React SPA that reads the dictionary (read-only) and shows "expected vs what happened". The Tauri app (T10) loads the very same build.

Deps: `@bana/ui`, `@bana/store` (`createHttpReader`), `@bana/core`, `@bana/quant` (only for client-side normalisation), `react-router-dom` 6, `@tanstack/react-query`.

## Data access
- A `DataSource` context wraps a `DictionaryReader`. On the web it's `createHttpReader('/data')`. In dev, a Vite plugin serves `DICTIONARY_PATH` at `/data`. In a static build, the dictionary is copied or deployed next to the site.
- Prices for charts: the dictionary doesn't hold raw prices, so `bana export-prices` (T09) writes `stocks/<T>/prices.json` (date, adjClose, volume, benchmark adjClose). The web app reads that file.
- All reads go through react-query hooks in `src/data/` (`useStock`, `useEvents`, `usePredictions`, `useTrends`, `useGroup`, `useIndex`).

## Routes and screens
```
/                      Home: HeroTrend (largest |change| trend of the last 2y), Spotlight rows: "Biggest surprises", "Biggest misses", "Good news, price down" (expectedImpact up & CAR < -3%), "Most wrong calls"
/explore               all events, FilterTabs by category + dropdown by stock/group, sorted by |CAR|
/moves                 Biggest moves: top abnormal returns, filterable by period
/stocks                library grid of stocks (name, ticker, 1y Pct, # events)
/stocks/:ticker        PriceChart with trend bands + markers, Expectations (earnings) table, Events list, Predictions with verdicts, PublisherStats
/groups, /groups/:id   GroupChart, shared trends with commonReason, members
/events/:id            EventCard large: full reasoning, sources, reaction of each related ticker, predictions that targeted this period
/glossary              every Term with long definitions, anchor per term (the "?" popover links here)
/calendar              upcoming earnings for tracked stocks (from earnings rows with a future date)
/updates               last analysis run per stock (lastAnalyzedAt) and the warnings
```
The `Ctrl K` search covers stocks, groups, events (title) and glossary terms.

The language toggle (FR/EN) is stored in `localStorage`, and the default comes from `navigator.language`.

## Done when
- `pnpm -F web dev` shows every screen against the test dictionary fixture (`apps/web/fixtures/dictionary/` with AAPL, NVDA and ASML.AS samples).
- `pnpm -F web build` gives a static `dist/`, with code-splitting per route; the main chunk is < 250 KB gzip.
- Playwright smoke test: open `/`, `/stocks/NVDA`, click a marker, open an event, toggle FR, check the "?" tooltip.

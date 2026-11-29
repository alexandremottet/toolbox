# b-analysis: plan

Status: all questions answered, waiting for your go-ahead. Nothing is built yet.

---

## Part 1. Your requirements

Written from your message. Where I rephrased, the meaning should be the same; correct anything that's off.

### Goal
Plan, then create, two things:
1. **A dictionary** of stock events and the reasons behind trends.
2. **A tool** that shows historical stock market analysis, comparing **what was expected** with **what really happened**.

### Display tool
- Shows historical stock market analysis: expected vs what really happened.
- Any framework or language is fine.
- Components well separated.
- Not too many comments in the code.
- Maybe a Rust UI app that also has a website, with the same UI for both.
- UI inspiration: the screenshot `Capture d’écran 2026-11-19 à 10.18.41.png`.

### Repository
- One monorepo, holding both the display tool and the tool that creates the dictionary.
- Preferably TypeScript, because it involves a lot of URL fetching.
- Repo: `/Users/alexandremottet/Documents/perso/b-analysis`.

### Dictionary
- Organised by stock. Apple, Nvidia and ASML for now.
- Stores the reasons for upward and downward trends: product announcements and other good news, buyouts, incidents, scandals, market reactions, events.
- It must be possible to:
  - update one stock or several stocks,
  - add a new stock,
  - define **groups of stocks** that share matching trends and reasons.
- For now it lives in the same folder. Later it must be possible to move it to another repo, because of data size.

### Analysis tool (builds the dictionary)
- Scans the two main stock market websites, or, preferably, **Financial Modeling Prep** (https://site.financialmodelingprep.com) through MCP. You will have a Starter or Premium account.
- For each requested stock: look at past news, analyse the articles, work out the reasons, store them in the dictionary.

### Your answers (2026-11-19)
1. Expected = what was said in the articles. Happened = what really happened.
2. Start with 5 years. Premium gives 30 years.
3. Use the FMP account, which has access to articles.
4. Criterion for the desktop app: a small bundle.
5. Language: both French and English.
6. Groups: set by hand.
7. ASML: Amsterdam listing.
8. Article reading: the cheapest option; speed is less important.

### Your precisions (2026-11-19)
- Data fetched from FMP must be cached, so nothing is fetched again when it's already there, for example when redoing an analysis.
- I may not have used the right words. Use the words the market uses, and always put a "?" icon next to a term that shows what it means.
- Am I missing something (maybe check with the skills)? This is educational and for fun, but I still want it to be precise.

---

## Part 2. My analysis

### 2.1 "Expected vs happened" (confirmed)
**Expected = what the articles said would happen. Happened = what really happened afterwards.**

So the analyzer extracts **predictions** from each article: a claim, a direction, a horizon and optionally a target. Examples:
- "Vision Pro will drive services growth next year"
- "Export ban could cut NVDA China revenue by 20%"
- "Analysts see ASML at 1,000 € by year-end"

Once the horizon has passed, each prediction is scored against reality:

| Expected (from the article) | Happened (measured) |
|---|---|
| Direction of the stock ("will rise / fall") | Price change over the horizon, also relative to the index |
| Price target | Actual price at the horizon date |
| Revenue / EPS / product impact claims | Reported figures (FMP earnings, income statements) |
| Immediate reaction ("shares should jump") | Day 1 / 5 / 20 reaction |

Each prediction gets a verdict: `right`, `wrong`, `partly` or `pending` (horizon not reached yet). That gives the UI views like "most wrong calls", "good news with a falling price", and the accuracy of each publisher.

### 2.2 Architecture overview

```
FMP API ──► collector ──► raw cache (news, prices, estimates)
                               │
                               ▼
                           analyzer  (moves detection + LLM reasoning)
                               │
                               ▼
                     dictionary (JSON files, git-friendly)
                               │
                               ▼
               ui (React) ──► web app  /  desktop app (Tauri, Rust shell)
```

Two flows, sharing one `core` package for types and schema:
- **Build flow** (CLI, Node/TS): fetch, then analyse, then write to the dictionary.
- **Display flow** (UI): reads the dictionary only. It never calls FMP directly, so the UI works offline and stays fast.

### 2.3 Monorepo layout (TypeScript, pnpm workspaces + Turborepo)

```
b-analysis/
  apps/
    web/            Vite + React, the website
    desktop/        Tauri 2 app (Rust shell) that loads the same UI
    cli/            `bana` command: add / update / group / rebuild
  packages/
    core/           domain types + zod schemas (Stock, Event, Trend, Group)
    fmp/            typed FMP client (rate limiting, retries, cache)
    collector/      fetch news, prices, estimates, article bodies
    quant/          returns, abnormal returns, move detection, scoring (pure maths)
    analyzer/       event classification, predictions, reasoning (LLM)
    store/          read/write dictionary through one interface
    ui/             shared React components (sidebar, cards, charts)
  data/
    dictionary/     the dictionary (moved to its own repo later)
    cache/          raw API responses + article text (gitignored)
```

Each package does one job and exposes one small public API. The UI depends only on `core` + `store`. The CLI depends on `collector` + `analyzer` + `store`.

### 2.4 Rust UI + website with the same UI
Options:
- **Tauri 2 (recommended).** A Rust desktop shell around a web UI. The website and the desktop app use literally the same React code, and the whole repo stays in TS apart from a thin Rust layer. Desktop-only extras (local file access to the dictionary, background updates) go in Rust commands.
- **Dioxus / Leptos (pure Rust UI, compiles to desktop + WASM web).** It's "more Rust", but the UI would leave the TS monorepo, the types would have to be duplicated in Rust, and the charting ecosystem is much thinner.
- **Web only.** This is the simplest option, and Tauri can be added later at almost no cost.

**Your criterion: a small bundle for the desktop app.** That points to Tauri:
- Tauri uses the operating system's own webview, so a typical app is about **3 to 10 MB**. An Electron app ships a whole Chromium and is around 100 MB or more.
- A Dioxus desktop app also uses the system webview, so its size is similar. Its advantages over Tauri don't outweigh losing the shared TS UI.
- To keep the bundle small: the dictionary is **not** bundled with the app. The app reads it from `DICTIONARY_PATH` on disk, or downloads it from the dictionary repo.

**Decision:** build the web app first, then wrap it with Tauri once the UI is stable.

### 2.5 Dictionary data model

```ts
Stock   { ticker, name, exchange, sector, groups[], lastAnalyzedAt }

Event   { id, tickers[], date, category, title, summary,
          sources[{url, publisher, publishedAt}],
          expectedImpact: 'up'|'down'|'neutral', confidence,
          reaction: { d1, d5, d20, vsIndex },        // measured
          expectation?: { kind: 'eps'|'revenue'|'guidance'|'priceTarget',
                          expected, actual },
          predictions: Prediction[],
          reasoning }

Prediction { id, eventId, ticker, source{url, publisher, publishedAt},
          claim, direction: 'up'|'down'|'neutral', horizonDays,
          target?: { metric: 'price'|'eps'|'revenue'|string, value },
          outcome?: { measuredAt, actual, changePct },
          verdict: 'right'|'wrong'|'partly'|'pending' }

Trend   { id, ticker, start, end, direction: 'up'|'down', changePct,
          drivers: eventId[], reason }

Group   { id, members[], name: { en, fr },
          sharedTrends[{ trendIds[], commonReason }] }
```

`category` uses market vocabulary (see 2.12) for your list: `product_launch` (announcements), `guidance` (good or bad outlook news), `m_and_a` (buyout), `operational_incident`, `scandal_governance`, plus `earnings`, `macro` (rates, tariffs, export controls), `analyst_action` (upgrades/downgrades, price targets), `legal_regulatory` and `other_catalyst`. "Market reaction" isn't a category: it is the measured part of every event (`reaction`).

**Storage:** one folder per stock, with one JSON file per year:
```
data/dictionary/
  index.json                 stocks + groups
  stocks/NVDA/events/2024.json
  stocks/NVDA/trends.json
  groups/semis.json
```
- Git-friendly: diffs stay readable, and updating one stock only touches its own folder.
- **Moving to another repo later:** `store` reads a `DICTIONARY_PATH` setting. Moving is then `git subtree split` into a new repo, added back as a submodule or a plain path. No code change.
- If the data grows large, `store` can switch to SQLite/DuckDB behind the same interface.

### 2.6 Analysis pipeline (per stock)
1. **Prices.** Daily history from FMP, plus the benchmark (QQQ / SPY, or the SOX index for the semis).
2. **Find moves worth explaining.** Abnormal returns versus the benchmark and sector (2.13) (for example a z-score above 2 on day returns, or a gap on earnings days), plus multi-week trend segments. This keeps us from analysing thousands of irrelevant articles.
3. **News around each move.** FMP stock news, press releases and earnings data for a window around the date. Then fetch the article bodies from the publisher URLs; this is where most of the URL fetching happens, with caching and politeness limits.
4. **Reasoning.** Claude Code (`claude -p`, your subscription) reads the articles for each move. It classifies the event, writes the reason, and extracts each article's predictions. Its output is validated against the `core` zod schemas.
5. **Scoring.** A plain-code step, with no LLM, compares each prediction with prices and reported figures once its horizon has passed. Re-running `update` re-scores the `pending` predictions.
6. **Trends.** Group consecutive moves into up/down trends and link them to their driver events.
7. **Groups.** Compare trends and reasons across members (for example NVDA + ASML hit by the same export-control news) and record a shared trend with a common reason.

**CLI:**
```
bana add ASML                     add a stock and run a full history scan
bana update AAPL NVDA             incremental: only since lastAnalyzedAt
bana update --all
bana group create semis NVDA ASML
bana rebuild NVDA --from 2020-01-01
```
Updates are incremental and idempotent. Event ids are deterministic (ticker + date + source hash), so re-running a scan never duplicates entries.

### 2.7 FMP: MCP vs API
- The **build tool** should call the FMP REST API directly from TS. It has to run unattended, in batches, with caching and retries, and MCP is designed for an assistant to call interactively, not for pipelines.
- **MCP** is still very useful during design and in Claude sessions, for exploring the data and checking what the plan returns. We use both.
- On scraping two big stock sites (for example Yahoo Finance, Investing.com or Boursorama): their terms of service usually forbid it, they block bots, and their page layouts change often. I'd keep this only as a fallback for full article text, through the source URLs FMP already returns.

### 2.8 UI (from the screenshot)
The screenshot is a calm, light, card-based media browser. Mapping it to stocks:

| Screenshot | b-analysis |
|---|---|
| Sidebar: Home / Explore / New & Popular | Home / Explore / Biggest moves |
| Library: Movies / TV shows / Music | Library: Stocks / Groups / Events |
| Your stuff: Downloads / Calendar / Requests | Your stuff: Watchlist / Calendar (earnings, events) / Updates (analysis runs) |
| Search bar with Ctrl K | Search for tickers, events, reasons |
| Tabs All / Movies / TV / Music + Genres | All / Product / Buyout / Incident / Scandal / Earnings + Sector or Group dropdown |
| Dark hero banner | Featured trend, for example "Nvidia's AI run 2023-24", with a mini chart and its key events |
| Spotlight cards with "BIGGEST RIGHT NOW" | "BIGGEST SURPRISE", "BIGGEST MISS", "GOOD NEWS, PRICE DOWN" cards |

**Main screens:**
- **Stock page:** price chart with event markers. Clicking a marker shows the reason and sources. Trend bands are coloured up or down. There's a panel of earnings expectations against actuals, and a table of expected vs actual reactions.
- **Group page:** normalised price lines for each member, with shared trends highlighted.
- **Event page:** the full reasoning, the sources, and the reaction of every related stock.

**Stack:** React + Tailwind, Radix primitives, lucide icons (the screenshot's icon style), and lightweight-charts or Recharts for prices.

### 2.9 Questions

**Answered (2026-11-19):**
- Expected vs happened: what the articles said would happen, compared with what really happened (see 2.1).
- History: start with 5 years. A Premium account allows up to 30 years, so history depth is a setting (`--from`).
- Articles: they come from your FMP account. FMP news gives title, snippet and URL; the full text is fetched from the URL when the publisher allows it.
- Desktop app: small bundle is the criterion, so Tauri (see 2.4).

**Decided:**
- **Reading articles: Claude Code on your Mac (`claude -p`) with your subscription.** It's the cheapest option because no API key is billed. It's slower, which is fine. The `analyzer` calls the LLM through an interface, so the Claude API can be plugged in later for scheduled runs.
- **ASML: Amsterdam listing `ASML.AS` (EUR).** Benchmark: AEX index. Price moves are measured in EUR. The listing stays a per-stock setting.
- **Language: French and English.** The UI uses i18n (`fr` / `en`) with a toggle. The analyzer writes `summary`, `reason` and `claim` in both languages, as `{ en, fr }`. Source articles keep their original language.
- **Groups: by hand.** `bana group create/add/remove` only. `group detect` is dropped from the plan. The shared trends inside a hand-made group are still computed.

### 2.10 Trade-offs
- **Tauri vs pure-Rust UI:** I chose code sharing and TS-only types over "Rust everywhere". The bundle size is about the same either way.
- **Article predictions are fuzzy:** many articles hedge ("could", "may"). The analyzer only keeps claims that have a direction and a horizon it can check, and stores a confidence score for each. Vague claims stay as context in the event but are never scored.
- **JSON files vs a database:** JSON is reviewable and easy to move to another repo, but slower to query at scale. The `store` interface keeps the switch cheap.
- **Detecting moves first vs reading all news:** detecting moves first is much cheaper and less noisy, but it can miss slow-burn reasons with no single big day. The trend segments partly cover that.
- **LLM reasoning:** it gives rich, human-readable reasons, but it is slow through Claude Code and can be wrong. Mitigations: every claim keeps its source URLs, there's a confidence score, and the measured price reaction is always shown next to it.

### 2.11 Cache (FMP data is fetched only once)
- Every FMP response is stored under `data/cache/fmp/<endpoint>/<symbol>/<params-hash>.json`, with its fetch date. Article bodies go in `data/cache/articles/<url-hash>.html` plus extracted text.
- **Immutable data** (past prices, past news, past earnings) is never fetched again. **Moving data** (today's prices, the latest news) has a TTL, and only the missing dates are fetched (incremental by date range).
- Analysis results are cached too, keyed by the hash of their inputs (articles + prompt version). `bana rebuild --reanalyze` re-runs the LLM on the cached data **without any FMP call**.
- `--offline` makes any cache miss an error, so you can be sure a run costs no API calls.
- The cache is gitignored by default. It can move to the dictionary repo or to external storage later, behind the same `DATA_PATH` setting.
- Note: FMP's terms of use limit redistribution of their data and of article text, so the dictionary keeps summaries + URLs, never full article text, and the cache stays private.

### 2.11b Article text source (configurable)
FMP returns, for each news item, a title, a short text and the publisher URL. Press releases and FMP's own articles have their full text. Setting `BANA_ARTICLE_BODY`:
- `fmp-only`: use only FMP's text, never visit publisher sites.
- `auto` (default): use FMP's text when it's long enough (≥ 150 words), and visit the publisher page only when it's too short and the article explains a big move.
- `always`: always visit the publisher page.
Each source in the UI shows what was actually read (FMP text, full article, or snippet only).

### 2.11c Git
Local git only for now, no GitHub remote. If it goes on GitHub later, everything is private: the monorepo and the dictionary repo (FMP's terms forbid redistributing their data).

### 2.12 Market vocabulary and the "?" help
The plan, code and UI use the standard terms. Every term shown in the UI has a "?" icon with a short definition in French and English, from one shared glossary (`packages/core/glossary.ts`, rendered by a `<Term id="abnormal_return" />` component). Your words mapped to market words:

| Your word | Market term |
|---|---|
| dictionary of reasons | event database / catalyst log |
| tendance grow/low | uptrend / downtrend, drawdown, rally |
| announcement, good stuff | catalyst, product launch, guidance raise |
| buyout | M&A (merger & acquisition), takeover |
| incident, scandal | operational incident, governance / reputational event |
| market reaction | price reaction, abnormal return (AR), cumulative abnormal return (CAR) |
| what articles expected | market expectations, consensus, analyst forecast, price target |
| expected vs happened | earnings surprise, beat / miss, forecast accuracy, hit rate |
| good news but price fell | "sell the news", priced in, news-reaction failure |
| group of stocks | basket, peer group, sector / theme |
| comparing to the index | benchmark, relative performance, beta |
| studying a reaction around a date | event study, event window |

Other terms with a "?": market cap, EPS, revenue, guidance, consensus, ex-dividend, stock split, adjusted price, pre-market / after-hours (BMO/AMC), volume, volatility, z-score, confounded event.

### 2.13 What you might be missing (for precision)
I checked against the analysis skills in your claude-trading-skills library (from my notes on it: market-news-analyst, news-reaction-failure-analyzer, earnings-calendar, data-quality-checker, scenario-analyzer) and against standard event-study practice. These are the points that would make results wrong if ignored:

1. **Adjusted prices.** NVDA split 4:1 (2021) and 10:1 (2024), and AAPL split 4:1 (2020). Raw prices create fake crashes, so always use split- and dividend-adjusted prices, and total return for long horizons.
2. **Exact timing.** Earnings come out after the close or before the open (AMC/BMO), and news can land at night. Each event is assigned to the **first trading session that could react** to it, in the exchange's time zone (New York for AAPL/NVDA, Amsterdam for ASML.AS). Getting this wrong attributes the move to the wrong day.
3. **No look-ahead bias.** "Expected" may only use articles **published before** the event window. Articles written after a move often explain it after the fact, and they are stored as explanations, not predictions.
4. **Remove the market and the sector.** NVDA often moves because all chips move. The reaction is measured as an **abnormal return** using a market model (stock vs benchmark beta), with the sector as a second benchmark (SOX for chips). Otherwise "Nvidia news" gets credit for a Fed day.
5. **Confounded events.** If two catalysts (or CPI/FOMC/earnings) hit the same window, the event is flagged `confounded` and is not used to score predictions.
6. **Base rate.** Stocks rise in most years, so "will go up" is right most of the time without any skill. Prediction accuracy is compared with a naive baseline, such as the share of up periods over the same horizon, otherwise publisher hit rates look better than they are.
7. **Priced in.** A beat can still drop the stock if the whisper number or expectations were higher. The earnings surprise is measured against the consensus at the time, and the "good news, price down" case (news-reaction failure, as in your skills library) gets its own view.
8. **Duplicate articles.** One Reuters story is syndicated by dozens of sites. Articles are de-duplicated (by title similarity and source) so one claim isn't counted 30 times. Each prediction counts once per publisher.
9. **Vague predictions.** Only claims with a direction + horizon (+ optional target) are scored (2.10).
10. **Volume and significance.** A move is only "a reaction" if it's statistically unusual (z-score on abnormal return), and volume is shown as confirmation.
11. **Currency.** ASML.AS is in EUR while the others are in USD. Comparisons inside a group use % returns, never prices.
12. **Data quality checks.** A validation step (inspired by data-quality-checker) catches wrong dates, gaps, and price-scale errors before analysis.
13. **LLM limits.** The LLM may invent a reason. Each reason must cite the source articles it used, low-confidence results are marked in the UI, and you can correct an event by hand (manual overrides are kept on re-runs).

These go in the pipeline as steps 2 (adjust, timing), 3 (dedupe, before/after split), 4 (abnormal return, confounding) and 5 (baseline). They cost little to build and make the "expected vs happened" numbers trustworthy.

### 2.14 Phases
The build is split into subagent briefs in [`tasks/`](tasks/README.md) (11 work packages in 4 waves).

0. Scaffold the monorepo (pnpm, Turborepo, TS config, lint), with `core` schemas and the glossary.
1. `fmp` client and `collector` for prices, news, estimates, with the cache (2.11) and data-quality checks.
2. `analyzer` and `store`, then build the dictionary for AAPL, NVDA, ASML.
3. The `cli` commands: add, update, group.
4. Web UI: Home, Stock page, Group page, Event page.
5. Tauri desktop wrapper.
6. i18n polish (fr/en), then split the dictionary into its own repo when the size requires it.

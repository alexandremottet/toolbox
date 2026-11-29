# T01: `@bana/core`: domain types, schemas, glossary, config

## Goal
The single shared vocabulary of the project. Every other package imports its types from here. It has no I/O and no dependencies except `zod`.

## Files
```
src/
  i18n.ts          Localized = { en: string; fr: string }, LocalizedSchema, t(l, lang)
  ids.ts           eventId(), predictionId(), trendId(): deterministic sha1 → 12 hex chars
  stock.ts         Stock, StockSchema
  price.ts         PriceBar, PriceSeries
  event.ts         EventCategory, Event, Reaction, Expectation, Source
  prediction.ts    Prediction, Verdict, Outcome
  trend.ts         Trend
  group.ts         Group, SharedTrend
  dictionary.ts    DictionaryIndex (index.json), YearFile (events/<year>.json)
  glossary.ts      GLOSSARY: Record<TermId, { term: Localized; short: Localized; long?: Localized }>
  config.ts        loadConfig(env = process.env): Config (zod-validated)
  index.ts
```

## Types (zod schema first; the TS type comes from `z.infer`)

```ts
Stock = {
  ticker: string               // our id, e.g. "ASML.AS"
  fmpSymbol: string            // what FMP calls it, usually = ticker
  name: string
  exchange: string             // "NASDAQ" | "EURONEXT" ...
  currency: 'USD' | 'EUR' | string
  timezone: string             // IANA, "America/New_York" | "Europe/Amsterdam"
  benchmark: string            // FMP symbol, "^GSPC" | "^AEX"
  sectorBenchmark?: string     // "^SOX"
  groups: string[]
  lastAnalyzedAt?: string      // ISO datetime
}

PriceBar = { date: string; open: number; high: number; low: number; close: number; adjClose: number; volume: number }

EventCategory = 'earnings' | 'guidance' | 'product_launch' | 'm_and_a' | 'operational_incident'
  | 'scandal_governance' | 'legal_regulatory' | 'macro' | 'analyst_action' | 'other_catalyst'

Source = { url: string; publisher: string; publishedAt: string; title: string; language?: string }

Reaction = {
  sessionDate: string          // first trading session that could react (see T04)
  ret: { d1: number; d5: number; d20: number }        // raw adjusted returns
  abnormal: { d1: number; d5: number; d20: number }   // vs market model
  car: number                  // cumulative abnormal return over [0, +5]
  zScore: number
  volumeRatio: number          // volume d0 / 20-day average
}

Expectation = { kind: 'eps' | 'revenue' | 'guidance' | 'price_target'; expected: number; actual?: number; surprisePct?: number }

Event = {
  id: string; tickers: string[]; date: string; timestamp?: string
  category: EventCategory
  title: Localized; summary: Localized; reasoning: Localized
  sources: Source[]
  expectedImpact: 'up' | 'down' | 'neutral'
  confidence: number           // 0..1
  reaction?: Reaction          // per primary ticker
  expectations: Expectation[]
  confounded: boolean
  confoundedBy: string[]       // other event ids or macro labels ("FOMC", "CPI")
  manual?: Partial<Event>      // human overrides, survive re-analysis
  analysis: { promptVersion: string; inputHash: string; model: string; at: string }
}

Verdict = 'right' | 'wrong' | 'partly' | 'pending' | 'unscorable'
Prediction = {
  id: string; eventId?: string; ticker: string; source: Source
  claim: Localized; quote: string             // verbatim sentence from the article
  direction: 'up' | 'down' | 'neutral'
  horizonDays: number                         // calendar days
  target?: { metric: 'price' | 'eps' | 'revenue' | 'other'; value: number; currency?: string }
  confidence: number
  outcome?: { measuredAt: string; actual: number; changePct: number; abnormalPct: number; baselineHitRate: number }
  verdict: Verdict
}

Trend = { id: string; ticker: string; start: string; end: string; direction: 'up' | 'down'
          changePct: number; maxDrawdownPct: number; drivers: string[]; reason: Localized }

SharedTrend = { trendIds: string[]; start: string; end: string; commonReason: Localized; eventIds: string[] }
Group = { id: string; name: Localized; members: string[]; sharedTrends: SharedTrend[] }

DictionaryIndex = { version: 1; stocks: Stock[]; groups: { id: string; name: Localized; members: string[] }[] }
YearFile = { ticker: string; year: number; events: Event[]; predictions: Prediction[] }
```

`eventId(ticker, date, category, firstSourceUrl)` and `predictionId(sourceUrl, quote)` must be stable across runs. That stability is what makes re-runs idempotent.

## Glossary
At least these `TermId`s, each with a 1-sentence `short` and a 2-4 sentence `long`, in both languages, written for a curious beginner:
`abnormal_return, car, event_study, event_window, benchmark, beta, market_model, z_score, catalyst, guidance, consensus, eps, revenue, earnings_surprise, beat_miss, price_target, analyst_rating, m_and_a, priced_in, sell_the_news, news_reaction_failure, uptrend, downtrend, drawdown, rally, basket, peer_group, adjusted_price, stock_split, dividend, total_return, bmo_amc, pre_market, after_hours, trading_session, volume, volatility, market_cap, confounded_event, look_ahead_bias, base_rate, hit_rate, look_back`.

Also add a `Term` lookup error: `glossaryTerm(id)` throws on an unknown id, so the UI can't reference a term that doesn't exist.

## Tests
- Schemas parse a full valid example of each type and reject the obvious invalid ones.
- Ids are deterministic and differ when an input differs.
- Every glossary entry has non-empty `en` and `fr` for `term` and `short`.
- `loadConfig` applies defaults and fails clearly without required fields.

# T04: `@bana/quant`: the maths (returns, moves, timing, scoring)

## Goal
All numeric logic as pure, tested functions. No I/O, no LLM. This is where the precision points of PLAN.md 2.13 live, so accuracy matters more than speed here.

Deps: `@bana/core`, `date-fns`, `date-fns-tz`. No stats library; the maths is small enough to write and test.

## Files and functions
```
src/
  calendar.ts
    tradingDays(prices: PriceBar[]): string[]
    reactionSession(timestamp: string, tz: string, days: string[], marketClose: string): string
      // a timestamp before the open → that day; during the session → that day;
      // after the close (AMC) or on a non-trading day → next trading day.
      // US close 16:00 NY, open 09:30. Euronext close 17:30 Amsterdam, open 09:00.
    sessionFromEarningsTime(date: string, time: 'bmo' | 'amc' | string, days: string[]): string

  returns.ts
    dailyReturns(prices: PriceBar[]): Map<string, number>       // from adjClose
    windowReturn(prices, from: string, offsetDays: number): number
    alignSeries(a, b): [date, ra, rb][]                         // inner join on date

  marketModel.ts
    fitMarketModel(stock, market, estimationEnd: string, length = 250): { alpha; beta; residualStd; n }
      // OLS on [-length-10, -11] days before the event: the estimation window ends before the event window.
    abnormalReturns(stock, market, model, from: string, days: number): { date; ar }[]
    car(ars): number
    reaction(stock, market, sector | undefined, sessionDate): Reaction
      // uses the sector benchmark as the market when given (two-factor is optional, v2)

  moves.ts
    detectMoves(stock, market, opts = { z: 2.0, minAbsAr: 0.03 }): Move[]
      // Move = { date; ar; zScore; volumeRatio }; also flag gaps: |open/prevClose - 1| > 3%
    segmentTrends(prices, opts = { minDays: 15, minChange: 0.15, reversal: 0.08 }): TrendSegment[]
      // zig-zag segmentation on adjClose: a new segment starts after a `reversal` move against it

  confounding.ts
    confounders(sessionDate, window: [number, number], others: { id; sessionDate }[], macro: { date; label }[]): string[]

  scoring.ts
    scorePrediction(p: Prediction, prices: PriceBar[], market: PriceBar[], asOf: string, actuals?): Prediction
      // pending if horizon not reached; unscorable if no direction/target;
      // direction: right if sign(abnormal over horizon) matches and |abnormal| > 1 residualStd·sqrt(h), partly if raw return matches but abnormal doesn't, else wrong;
      // price target: right within ±5%, partly if direction right; eps/revenue: compare with actuals.
    baselineHitRate(prices, direction, horizonDays): number
      // share of all historical windows of that length that moved in that direction: the "naive" score
    publisherStats(predictions): { publisher; n; hitRate; baseline; edge }[]

  sharedTrends.ts
    sharedTrends(group: Group, trendsByTicker: Map<string, Trend[]>, eventsByTicker): SharedTrend[]
      // overlapping same-direction trends (>= 60% time overlap) across >= 2 members whose drivers share an event or the same category within ±5 days
```

## Tests (this package must have the most tests)
- `reactionSession`: AAPL earnings at 16:30 NY on a Thursday → Friday; at 16:30 on a Friday → Monday; at 08:00 → same day; on US Thanksgiving → next trading day; ASML at 07:00 Amsterdam → same day.
- Splits: a fixture around NVDA's 10:1 split (2024-06-10) has no fake -90% day when using adjClose.
- Market model: on synthetic data `stock = 0.001 + 1.5·market + noise`, beta ≈ 1.5 ± 0.05.
- Abnormal return of a stock that moves exactly like the market is ≈ 0.
- `detectMoves` finds a planted 4σ day and ignores ordinary days.
- `segmentTrends` on a synthetic up-down-up series returns 3 segments with the right dates.
- Scoring: every verdict branch has a test, including `pending` before the horizon is reached and the baseline in a steady uptrend (> 0.5).
- Look-ahead guard: `fitMarketModel` throws if any estimation day is >= the event date.

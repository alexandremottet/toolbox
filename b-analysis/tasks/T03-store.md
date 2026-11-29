# T03: `@bana/store`: read/write the dictionary

## Goal
One interface to the dictionary files, so nothing else knows the folder layout. Moving the dictionary to another repo is then only a change to `DICTIONARY_PATH` (PLAN.md 2.5).

Deps: `@bana/core`, `zod`. Node `fs/promises` for the file backend.

## Layout on disk
```
<DICTIONARY_PATH>/
  index.json                         DictionaryIndex
  stocks/<TICKER>/events/<YYYY>.json YearFile (events + predictions of that year)
  stocks/<TICKER>/trends.json        Trend[]
  groups/<groupId>.json              Group (with computed sharedTrends)
```
JSON is written pretty-printed (2 spaces), with keys in a stable order and arrays sorted (events by date then id), so git diffs stay small and re-runs that change nothing produce no diff.

## Public API
```ts
interface DictionaryReader {
  index(): Promise<DictionaryIndex>
  stock(ticker: string): Promise<Stock | undefined>
  events(ticker: string, range?: { from?: string; to?: string }): Promise<Event[]>
  event(id: string): Promise<Event | undefined>
  predictions(ticker: string, range?: { from?: string; to?: string }): Promise<Prediction[]>
  trends(ticker: string): Promise<Trend[]>
  group(id: string): Promise<Group | undefined>
}

interface DictionaryWriter extends DictionaryReader {
  upsertStock(stock: Stock): Promise<void>
  upsertEvents(ticker: string, events: Event[]): Promise<{ added: number; updated: number }>
  upsertPredictions(ticker: string, predictions: Prediction[]): Promise<{ added: number; updated: number }>
  replaceTrends(ticker: string, trends: Trend[]): Promise<void>
  upsertGroup(group: { id: string; name: Localized; members: string[] }): Promise<void>
  setSharedTrends(groupId: string, shared: SharedTrend[]): Promise<void>
  removeFromGroup(groupId: string, ticker: string): Promise<void>
}

createFsStore(root: string): DictionaryWriter            // Node
createHttpReader(baseUrl: string, fetch?: typeof fetch): DictionaryReader   // browser, read-only
```

Rules:
- **Upsert by id.** If the stored event has `manual` overrides, they are kept and re-applied on top of the new version.
- `event(id)` uses an id → (ticker, year) lookup, built lazily from the year files.
- Every file read is validated with the core schemas. A corrupt file fails with its path.
- Writes are atomic (tmp + rename). There is one writer process at a time, so no locking.
- `createHttpReader` reads the same layout over HTTP: that is how the web app reads a dictionary served as static files.

## Tests
- Round-trip on a temp dir: write, read back, deep-equal.
- Upserting the same events twice gives `{added: 0, updated: 0}` and leaves the files byte-identical.
- A manual override survives an upsert of a new analysis.
- The HTTP reader reads the same fixtures through a fake fetch.

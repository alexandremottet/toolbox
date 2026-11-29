# T07: `@bana/analyzer`: from bundle to events, predictions, trends

## Goal
Turn a collector `Bundle` into dictionary entries: explain the detected moves with events, extract the articles' predictions, score them, build trends and the shared trends of groups. The maths is called from `@bana/quant`; this package handles orchestration and the LLM.

Deps: `@bana/core`, `@bana/quant`, `@bana/store`, `zod`, `execa` (for `claude -p`). Optional: `@anthropic-ai/sdk` for the API adapter.

## LLM adapter
```ts
interface Llm { name: string; complete<T>(req: { system: string; prompt: string; schema: z.ZodType<T>; maxTokens?: number }): Promise<T> }
createClaudeCliLlm(opts?: { bin?: string; model?: string; concurrency?: number }): Llm
createAnthropicApiLlm(opts: { apiKey: string; model: string }): Llm
```
- `claude-cli` (default, PLAN.md 2.9): runs `claude -p --output-format json` with the prompt on stdin. It asks for a single JSON object, extracts it, and validates it with the schema. If validation fails, it retries once with the zod error appended to the prompt. Default concurrency: 2.
- **LLM result cache:** `$DATA_PATH/cache/llm/<sha1(promptVersion + system + prompt)>.json`. Re-running with the same inputs and prompt version never calls the LLM again. Bumping `PROMPT_VERSION` invalidates it.

## Pipeline
```ts
analyze(bundle: Bundle, deps: { llm: Llm; store: DictionaryWriter; asOf: string; reanalyze?: boolean }): Promise<AnalyzeReport>
```
1. `moves = detectMoves(...)` plus every earnings date (always an event, even without a big move).
2. For each move: `session`, `reaction`, and the candidate articles. **Before** articles = published in [session-30d, session) → used for predictions/expectations only. **Around/after** articles = [session-1d, session+3d] → used for the explanation.
3. **Explain prompt** (one per move): input = ticker, date, reaction numbers, earnings row if any, and the around/after articles (title, publisher, date, body truncated to ~1,500 words each, max 8 articles). Output schema:
   `{ category, title{en,fr}, summary{en,fr}, reasoning{en,fr}, expectedImpact, confidence, sourceUrls[] }`.
   Rules in the system prompt: use only the given articles; every claim must be backed by a `sourceUrls` entry; say "unclear" with a low confidence rather than guessing; use market vocabulary; French must read naturally, not as a literal translation.
4. **Predict prompt** (one per *before* article, batched 5 per call): extract only forward-looking claims about this stock with a direction and a horizon (explicit, or implied: "this quarter" = to the next earnings date, "next year" = 365d). Output: `{ quote, claim{en,fr}, direction, horizonDays, target?, confidence }[]`. Hedged claims without a direction are dropped.
5. Build `Event`s (ids from `@bana/core`), plus `expectations` from the earnings rows (eps, revenue, surprise %), and `confounders(...)`.
6. Score every prediction with `scorePrediction(asOf)`. Previously `pending` predictions are re-scored on every run.
7. `segmentTrends`, then each trend's `drivers` = events inside it ranked by |CAR|, then a short **trend reason prompt** (top 5 driver summaries → `reason{en,fr}`).
8. Write through the store (upserts, so manual overrides survive). Update `stock.lastAnalyzedAt`.
9. For every group containing the stock, recompute `sharedTrends` and ask for a `commonReason` with a short prompt.

Prompts live in `src/prompts/*.ts` as functions returning strings, with `PROMPT_VERSION` exported. Prompts include 1 worked example each.

`AnalyzeReport = { moves, events: {added, updated}, predictions: {added, updated, scored}, llmCalls, llmCacheHits, warnings[] }`

## Tests
- A fake `Llm` returning fixtures: the full pipeline on a small NVDA fixture bundle writes the expected files (snapshot).
- Look-ahead: a prediction is never extracted from an article published after its session date.
- Running twice makes 0 LLM calls the second time and produces no file change.
- The schema-repair retry works when the first answer is invalid JSON.

# Build tasks (subagent briefs)

Each file in this folder is a self-contained brief for one subagent. `PLAN.md` at the repo root is the source of truth for intent; these briefs are the source of truth for **what code to write**.

## The work packages

| # | Package | Brief | Depends on | Wave |
|---|---|---|---|---|
| T00 | repo scaffold | [T00-scaffold.md](T00-scaffold.md) | none | 0 |
| T01 | `packages/core` | [T01-core.md](T01-core.md) | T00 | 0 |
| T02 | `packages/fmp` (client + cache) | [T02-fmp.md](T02-fmp.md) | T01 | 1 |
| T03 | `packages/store` | [T03-store.md](T03-store.md) | T01 | 1 |
| T04 | `packages/quant` (returns, moves, scoring) | [T04-quant.md](T04-quant.md) | T01 | 1 |
| T05 | `packages/ui` (components) | [T05-ui.md](T05-ui.md) | T01 | 1 |
| T06 | `packages/collector` | [T06-collector.md](T06-collector.md) | T02, T03 | 2 |
| T07 | `packages/analyzer` (LLM reasoning) | [T07-analyzer.md](T07-analyzer.md) | T03, T04 | 2 |
| T08 | `apps/web` | [T08-web.md](T08-web.md) | T03, T05 | 2 |
| T09 | `apps/cli` (`bana`) | [T09-cli.md](T09-cli.md) | T06, T07 | 3 |
| T10 | `apps/desktop` (Tauri) | [T10-desktop.md](T10-desktop.md) | T08 | 3 |

```
wave 0   T00 ─► T01
wave 1          ├─► T02  fmp
                ├─► T03  store
                ├─► T04  quant
                └─► T05  ui
wave 2   T02+T03 ─► T06 collector
         T03+T04 ─► T07 analyzer
         T03+T05 ─► T08 web
wave 3   T06+T07 ─► T09 cli
         T08     ─► T10 desktop
```

Packages in the same wave touch different folders, so they can run in parallel without conflicts. The only shared file is `packages/core`: after wave 0, any change to it goes through the orchestrator, never through a wave-1+ subagent directly.

Change from PLAN.md 2.3: the pure maths (returns, abnormal returns, move detection, scoring) is split out of `analyzer` into `packages/quant`. It has no I/O, it's the part that must be precise, and it can be built and tested in parallel with everything else.

## Conventions for every subagent

**Stack**
- Node 22, pnpm 9 workspaces, Turborepo, TypeScript 5 `strict` + `noUncheckedIndexedAccess`, ESM only.
- Validation: `zod`. Tests: `vitest`. Lint/format: `biome`.
- Package names: `@bana/<name>`. Each package exports from `src/index.ts` only.

**Code style**
- Few comments. Code should read without them; comment only a non-obvious *why* (a market convention, an FMP quirk).
- Small files, one responsibility each. Named exports, no default exports (except where a framework needs one).
- Pure functions where possible; I/O at the edges (fmp, store, collector, cli).
- No `any`. Parse every external input (FMP, LLM output, files on disk) with a zod schema from `@bana/core`.
- Dates: ISO strings `YYYY-MM-DD` for trading days, ISO datetimes with offset for timestamps. Use `date-fns` + `date-fns-tz`; never `new Date(string)` on a date-only string.
- Money and returns are `number`; returns are decimals (0.034 = +3.4%), never percents.

**Done means**
- `pnpm -F @bana/<name> build test lint` passes.
- Public API matches the brief (names and signatures). If the brief is wrong, stop and report rather than inventing a different API.
- Tests use fixtures in `src/__fixtures__/`, never live network. FMP fixtures are real responses trimmed to a few rows.

**Out of scope for every subagent**
- Editing another package's source.
- Adding a dependency that is not listed in its brief without saying so in its report.
- Calling the live FMP API or the LLM in tests.

## Settings (env, read by `@bana/core/config`)

| Variable | Default | Used by |
|---|---|---|
| `FMP_API_KEY` | (required for fetching) | fmp |
| `DATA_PATH` | `./data` | fmp cache, collector |
| `DICTIONARY_PATH` | `$DATA_PATH/dictionary` | store, web, desktop |
| `BANA_LLM` | `claude-cli` | analyzer (`claude-cli` or `anthropic-api`) |
| `BANA_OFFLINE` | `0` | fmp: `1` makes a cache miss an error |
| `BANA_ARTICLE_BODY` | `auto` | collector: `fmp-only`, `auto` or `always` (T06 step 4) |
| `BANA_MIN_FMP_WORDS` | `150` | collector: below this, FMP text counts as too short in `auto` |

# T09: `apps/cli`: the `bana` command

## Goal
The user-facing entry point to build and maintain the dictionary. It is thin: parse args, wire `fmp` + `collector` + `analyzer` + `store`, print a clear report.

Deps: all `@bana/*` back-end packages, `commander`, `picocolors`, `ora`.

## Commands
```
bana init                                   create DICTIONARY_PATH/index.json if missing
bana add <ticker> [--fmp-symbol S] [--benchmark ^GSPC] [--sector ^SOX] [--from 2021-01-01]
                                            profile from FMP → Stock; asks nothing (flags or defaults); then runs update
bana update [tickers...] [--all] [--from D] [--to D]
                                            incremental: from lastAnalyzedAt (minus 30d, to re-check recent events) to today
bana rebuild <ticker> [--from D] [--reanalyze]
                                            full range; --reanalyze ignores the LLM cache (FMP cache is still used)
bana rescore [tickers...] [--all]           only re-score pending predictions (no LLM, no FMP except new prices)
bana group create <id> --name-en "Semis" --name-fr "Semi-conducteurs" <tickers...>
bana group add <id> <tickers...>  |  bana group remove <id> <tickers...>  |  bana group list
bana export-prices [tickers...]             writes stocks/<T>/prices.json for the UI
bana status                                 per stock: range covered, events, predictions by verdict, last run, cache size
bana cache stats | bana cache prune --older-than 180d   (only mutable chunks)
```
Global flags: `--offline` (cache only), `--article-body fmp-only|auto|always`, `--llm claude-cli|anthropic-api`, `--dry-run` (no store writes, prints a diff summary), `--verbose`.

## Defaults for the first 3 stocks
| ticker | fmpSymbol | benchmark | sector | currency | tz |
|---|---|---|---|---|---|
| AAPL | AAPL | ^GSPC | ^NDX | USD | America/New_York |
| NVDA | NVDA | ^GSPC | ^SOX | USD | America/New_York |
| ASML.AS | ASML.AS | ^AEX | ^SOX | EUR | Europe/Amsterdam |

The defaults are inferred from the FMP profile (exchange → benchmark and tz). They can be overridden by flags and are stored in index.json.

## Output
At the end of each command, a short table: stock, moves found, events +/~, predictions +/~/scored, LLM calls (cached), FMP calls (cached), warnings. Exit code 1 on quality errors.

## Tests
- Command parsing for every command (unit).
- An end-to-end run with `--offline` on fixture caches (fake LLM through `BANA_LLM=fake`) creates the expected dictionary.

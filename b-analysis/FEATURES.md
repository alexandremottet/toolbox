# B-Analysis: features

Dictionary of the events behind stock moves, and a viewer comparing what articles expected with what happened. Setup and layout: [README.md](README.md). Method design: [METHODS.md](METHODS.md).

| Package | Features |
|---|---|
| `web/` | Viewer. Pages: home, stocks and a stock, groups and a group, an event, moves, calendar, methods, explore, watchlist, updates, glossary (`web/src/routes/`). |
| `cli/` | `bana`: `init`, `add`, `update`, `rebuild`, `rescore`, `group create/add/remove/list`, `export-prices`, `methods`, `status`, `cache stats/prune`, `probe` (`cli/src/program.ts`). |
| `core/` | Domain schemas, config, glossary (FR/EN), ids. |
| `fmp/` | Financial Modeling Prep client with cache (free plan budget). |
| `store/` | Dictionary reader and writer (fs and http). |
| `quant/` | Returns, abnormal moves, scoring. |
| `methods/` | Prediction methods compared with the articles: articles, earnings score, PEAD, catalyst quality, analyst consensus, news failure, move cohort. |
| `collector/` | News and article sources: dates, dedupe, quality, robots, body extraction. |
| `analyzer/` | LLM reading of articles, per stock and per group. |
| `ui/` | Components, with a preview app. |

`PLAN.md` and `tasks/` are the original work packages, kept as history; they do not describe the current state.

---
'@toolbox/b-analysis': minor
'@toolbox/b-analysis-analyzer': minor
'@toolbox/b-analysis-cli': minor
'@toolbox/b-analysis-collector': minor
'@toolbox/b-analysis-core': minor
'@toolbox/b-analysis-fmp': minor
'@toolbox/b-analysis-methods': minor
'@toolbox/b-analysis-quant': minor
'@toolbox/b-analysis-store': minor
'@toolbox/b-analysis-ui': minor
'@toolbox/desktop': minor
---

Add B-Analysis, moved from its own repository: a dictionary of stock events and the reasons behind each move, and a viewer comparing what articles expected with what happened.

- `b-analysis/web` keeps its own UI (React 18, Tailwind 3, its own light/dark theme) and gains the Toolbox port, base path and launcher link.
- Its libraries (`core`, `fmp`, `store`, `quant`, `methods`, `collector`, `analyzer`, `ui`) and the `bana` CLI now live under `b-analysis/` as `@toolbox/b-analysis-*` packages exporting their sources, so Turbo and the tsup builds are gone; the CLI runs with `tsx` (`pnpm bana …`).
- `@toolbox/desktop`: the shell now reads the B-Analysis dictionary from disk (`dictionary_root`, `set_dictionary_root`, `read_dictionary_file`), replacing the app's own Tauri shell.

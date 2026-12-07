# @toolbox/b-analysis

## 0.2.2

### Patch Changes

- 9542eab: No change in behaviour. The CNC machine panel, the keyboard shortcuts and the core data and types modules are split into smaller files, and B-Analysis is built with Vite 8. Tests no longer depend on the speed of the machine, and CI runs them on every push.
- Updated dependencies [9542eab]
  - @toolbox/b-analysis-ui@0.2.1

## 0.2.1

### Patch Changes

- Updated dependencies [f00291b]
  - @toolbox/platform@0.2.1

## 0.2.0

### Minor Changes

- a742855: Add B-Analysis, moved from its own repository: a dictionary of stock events and the reasons behind each move, and a viewer comparing what articles expected with what happened.
  
  - `b-analysis/web` keeps its own UI (React 18, Tailwind 3, its own light/dark theme) and gains the Toolbox port, base path and launcher link.
  - Its libraries (`core`, `fmp`, `store`, `quant`, `methods`, `collector`, `analyzer`, `ui`) and the `bana` CLI now live under `b-analysis/` as `@toolbox/b-analysis-*` packages exporting their sources, so Turbo and the tsup builds are gone; the CLI runs with `tsx` (`pnpm bana …`).
  - `@toolbox/desktop`: the shell now reads the B-Analysis dictionary from disk (`dictionary_root`, `set_dictionary_root`, `read_dictionary_file`), replacing the app's own Tauri shell.

### Patch Changes

- Updated dependencies [a742855]
- Updated dependencies [a742855]
  - @toolbox/b-analysis-core@0.2.0
  - @toolbox/b-analysis-methods@0.2.0
  - @toolbox/b-analysis-quant@0.2.0
  - @toolbox/b-analysis-store@0.2.0
  - @toolbox/b-analysis-ui@0.2.0
  - @toolbox/platform@0.2.0

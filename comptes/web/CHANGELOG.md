# @toolbox/comptes

## 0.2.1

### Patch Changes

- Updated dependencies [f00291b]
  - @toolbox/platform@0.2.1

## 0.2.0

### Minor Changes

- c4a5de3: Initial release of Comptes, a local-first bank extract analyzer.

  - `@toolbox/rules`: declarative rule engine (`Rule`, `firstMatch`, `pipeline`, `regexTable`).
  - `@toolbox/ofx`: OFX parser for SGML 1.x and XML 2.x, bank and credit card statements, with charset detection.
  - `@toolbox/merchant-lookup`: online merchant identification (SIRENE, Wikidata, Commons logo), logo search strategies and text similarity.
  - `@toolbox/comptes-core`: accounts domain with categories, offline brand seed, classifier (NAF to category, recurring checks), app-data merge and export, analytics.
  - `@toolbox/comptes`: React 19 and Tailwind v4 UI (FR/EN, light/dark/system) with Recharts, multi-extract import with FITID deduplication, IndexedDB persistence, app-data import (replace or merge) and export.

- 6657a08: Add monthly viewing filter
- c4a5de3: Export files are now named `comptes-YYYY-MM-DD.comptes.json` so app saves stand out on the file system while staying plain JSON. Older `comptes-export-*.json` files still import.
- f643450: Add check for overlaping period durant extract import
- a742855: Turn the repository into the Toolbox monorepo hosting several apps.

  - Rename the `@comptes/*` scope to `@toolbox/*` and lay the repository out by product: `comptes/web` and `comptes/core`, `patrons/web`, `desktop/shell`, and generic packages under `shared/`.
  - Organize app sources by feature (`app/`, `features/`, `entities/`, `shared/`), with layer rules checked by tests through the new `@toolbox/boundaries` package.
  - `@toolbox/theme`: shared design tokens with light/dark modes and five palettes, Tailwind utilities, `useTheme` and `ThemeSwitcher`, and a Vite plugin that applies the saved theme before first paint.
  - `@toolbox/platform`: printing and downloads that work both on the web and in the desktop shell.
  - `@toolbox/patrons`: new app printing 1:1 2D templates (flat bracket, mirrored flat bracket, gusset bracket gauge) with parameters, preview, print and SVG export.
  - `@toolbox/desktop`: launcher and Tauri 2 shell, either one desktop app with an Apps menu for every app, or one desktop app per app; apps are discovered from the `toolbox` field of each `<product>/web/package.json`.
  - `@toolbox/comptes`: uses the shared theme (palette picker in Settings); the previously saved light/dark choice is kept.

### Patch Changes

- 1052942: Improve UX on big screen.
- ef26076: Fix last month issue and add banner warning
- Updated dependencies [c4a5de3]
- Updated dependencies [6657a08]
- Updated dependencies [f643450]
- Updated dependencies [a742855]
- Updated dependencies [ef26076]
  - @toolbox/rules@0.2.0
  - @toolbox/ofx@0.2.0
  - @toolbox/merchant-lookup@0.2.0
  - @toolbox/comptes-core@0.2.0
  - @toolbox/theme@0.2.0
  - @toolbox/platform@0.2.0

# @toolbox/comptes-core

## 0.2.0

### Minor Changes

- c4a5de3: Initial release of Comptes, a local-first bank extract analyzer.

  - `@toolbox/rules`: declarative rule engine (`Rule`, `firstMatch`, `pipeline`, `regexTable`).
  - `@toolbox/ofx`: OFX parser for SGML 1.x and XML 2.x, bank and credit card statements, with charset detection.
  - `@toolbox/merchant-lookup`: online merchant identification (SIRENE, Wikidata, Commons logo), logo search strategies and text similarity.
  - `@toolbox/comptes-core`: accounts domain with categories, offline brand seed, classifier (NAF to category, recurring checks), app-data merge and export, analytics.
  - `@toolbox/comptes`: React 19 and Tailwind v4 UI (FR/EN, light/dark/system) with Recharts, multi-extract import with FITID deduplication, IndexedDB persistence, app-data import (replace or merge) and export.

- 6657a08: Add monthly viewing filter
- f643450: Add check for overlaping period durant extract import

### Patch Changes

- ef26076: Fix last month issue and add banner warning
- Updated dependencies [c4a5de3]
  - @toolbox/rules@0.2.0
  - @toolbox/ofx@0.2.0
  - @toolbox/merchant-lookup@0.2.0

---
'@comptes/rules': minor
'@comptes/ofx': minor
'@comptes/merchant-lookup': minor
'@comptes/core': minor
'@comptes/web': minor
---

Initial release of Comptes, a local-first bank extract analyzer.

- `@comptes/rules`: declarative rule engine (`Rule`, `firstMatch`, `pipeline`, `regexTable`).
- `@comptes/ofx`: OFX parser for SGML 1.x and XML 2.x, bank and credit card statements, with charset detection.
- `@comptes/merchant-lookup`: online merchant identification (SIRENE, Wikidata, Commons logo), logo search strategies and text similarity.
- `@comptes/core`: accounts domain with categories, offline brand seed, classifier (NAF to category, recurring checks), app-data merge and export, analytics.
- `@comptes/web`: React 19 and Tailwind v4 UI (FR/EN, light/dark/system) with Recharts, multi-extract import with FITID deduplication, IndexedDB persistence, app-data import (replace or merge) and export.

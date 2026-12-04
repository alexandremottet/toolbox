# Comptes (`@toolbox/comptes`): features

Local bank extract analysis, FR/EN. Code in `src/features/<name>/`, tests in `test/app.test.tsx`. Concepts: [README.md](README.md).

- **Extracts**: add `.ofx` files from any bank; operations deduplicated; overlapping extracts trusted or flagged with a confidence score.
- **Overview**: expense donut and monthly chart; period, single month and month stepping; warns when the period goes past the last operation.
- **Operations**: search by label or by amount as displayed; hide an operation; pick a category on one operation, applied to its merchant.
- **Brands**: merchants with logo; re-categorise a brand; name recurring checks once.
- **Categories**: table and chart in € or %; custom categories; tax sub-labels.
- **Settings**: language, logo sources and keys, app data export / import (replace or merge).
- UI state (tab, period, filters) kept in the URL and in app data; restored on reload.
- Data stays in the browser (IndexedDB).

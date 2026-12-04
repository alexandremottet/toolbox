# `@toolbox/comptes-core`: features

Accounts domain, pure TypeScript. Tests in `test/`.

- Normalize operations: merchant names, transfer counterparts, brands behind card prefixes, labels without memo. `src/classify.ts`, `src/brands.ts`
- App data: owner detection, classification, refunds netted, merge of extracts, hidden operations, export / import. `src/appdata.ts`
- Overlapping extracts: known operations re-exported under a new FITID are skipped; mismatch scored.
- Analytics per period and category; a late salary counts in the next month. `src/analytics.ts`
- NAF mapping, sub-labels, custom categories, recurring checks.
- `pnpm analyze`: CLI analysis of extracts.

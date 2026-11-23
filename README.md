# Comptes

Local-first bank extract analysis. pnpm monorepo:

- `packages/rules` (`@comptes/rules`) — tiny declarative rule engine (`Rule`, `firstMatch`, `pipeline`, `regexTable`).
- `packages/ofx` (`@comptes/ofx`) — OFX parser (SGML 1.x / XML 2.x, bank + credit card, charset detection).
- `packages/merchant-lookup` (`@comptes/merchant-lookup`) — app-agnostic online identification: name/activity/website/logo lookup strategies (SIRENE, Wikidata, Commons logo), logo-search strategies for the picker, text similarity.
- `packages/core` — the accounts domain: categories, offline brand seed, classifier (NAF to category, recurring checks), app-data merge/export, analytics.
- `apps/web` — React 19 + Tailwind v4 frosted-glass UI (light/dark/system), Recharts.

```sh
pnpm install
pnpm dev                       # http://localhost:5180
pnpm test                      # core unit tests
pnpm analyze ~/Downloads/*.ofx # terminal summary, no UI
```

## Concepts

- **Operation extract**: `.ofx` export from a bank. Add as many as you want, from any bank/account. Operations are deduplicated per account by FITID; each operation remembers which extracts contain it.
- **App data**: the app's save (`comptes-YYYY-MM-DD.comptes.json`; older `comptes-export-*.json` files still import): accounts, extracts, raw operations, hidden operations, manual overrides, settings, plus an `analysis` snapshot (ignored on import). Import can replace or merge.

UI (FR/EN) state — tab, period, filters — lives in the URL query string and in app data (`ui`).

### Extending

- **Merchant lookup** (`packages/merchant-lookup/src/lookup.ts`), run by the app itself in the background: `LookupProvider` strategies (`recherche-entreprises` SIRENE, `wikidata` website + logo, `commons-logo`); if a name is found without website/logo, missing providers retry with that name. Only cleaned card-merchant labels are sent, never transfer names or amounts. Results are cached in app data (`lookups`). Add a provider to `LOOKUP_PROVIDERS`.
- **Logo search** (`packages/merchant-lookup/src/logos.ts`): `LogoSearchProvider` strategies (favicons, Wikimedia Commons, Brandfetch and Google Custom Search when keys are set in Settings — keys stay in localStorage, never exported). Picked logos are stored in app data, embedded as base64 PNG when the source allows CORS, otherwise as a URL. Paste, drop or upload an image too.
- **Custom categories** (`customCategories`, ids `custom:<slug>`) and **sub-labels** (`subLabelRules`: regex per category, e.g. taxe foncière / impôt sur le revenu) are part of app data.
- **Recurring checks**: checks with the same amount (2+ times) become one merchant `CHK:<cents>`, so they can be named and categorised once (Brands tab).
- Rule tables (`Rule[]` + `firstMatch`) replace if-chains: kind detection, counterpart extraction, merchant identification, NAF mapping, import checks.

Classification is recomputed from raw data on every load, so brand/rule improvements apply to old saves.
Data stays in the browser (IndexedDB). Logos are favicons fetched by brand domain (Google or DuckDuckGo, or off).

Extend brands in `packages/core/src/brands.ts`, keyword rules in `packages/core/src/classify.ts`.

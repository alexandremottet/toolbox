# Toolbox

pnpm monorepo of local-first apps (React 19, Vite, Tailwind v4), each also a desktop app through one Tauri 2 shell. Layout, theme and shell: [README.md](README.md).

## Features

Read the `FEATURES.md` of a package before changing it, and update it in the same change when a user-facing feature is added, changed or removed.

- Index: [FEATURES.md](FEATURES.md)
- CNC: [cnc/FEATURES.md](cnc/FEATURES.md) ([web](cnc/web/FEATURES.md), [prep](cnc/prep/FEATURES.md), [core](cnc/core/FEATURES.md), [stock](cnc/stock/FEATURES.md), [editor](cnc/editor/FEATURES.md)); protocol and data details in [cnc/README.md](cnc/README.md)
- Comptes: [comptes/FEATURES.md](comptes/FEATURES.md) ([web](comptes/web/FEATURES.md), [core](comptes/core/FEATURES.md))
- Patrons: [patrons/web/FEATURES.md](patrons/web/FEATURES.md)
- B-Analysis: [b-analysis/FEATURES.md](b-analysis/FEATURES.md) (one `FEATURES.md` per package under `b-analysis/`)
- Desktop shell and CNC hub: [desktop/shell/FEATURES.md](desktop/shell/FEATURES.md)
- Shared: [shared/FEATURES.md](shared/FEATURES.md) (one `FEATURES.md` per package under `shared/`)

## Commands

```sh
pnpm test                          # every package, one vitest process
npx vitest run cnc/web             # one package
pnpm typecheck
pnpm dev:cnc | dev:prep | dev:comptes | dev:patrons | dev:b-analysis
```

## Rules

- `src/` is `app/` (composition), `features/<name>/` (never imports another feature), `shared/` (imports nothing above). `test/architecture.test.ts` enforces it.
- A package belongs to a product until a second product needs it; then it moves to `shared/`.
- Keep files small: one component per file once a file holds several; a file past about 300 lines is split before more is added.
- CNC apps: no glass, gradient, pill or large-radius classes (`test/style-guard.test.ts`).
- UI text is French in CNC, Prépa and Patrons; FR/EN in Comptes and B-Analysis. Code, comments and docs are English.
- `b-analysis/` uses Biome (`pnpm lint:b-analysis`); the rest uses Prettier.

## Tests

CI runners are 4 to 5 times slower than a laptop. A test must not depend on speed.

- No per-test timeout argument and no `{ timeout }` on `waitFor` / `findBy`: the shared config sets them.
- No `setTimeout` sleep to wait for a debounce: `waitFor` the result, or fake timers for "nothing happened".
- Tests of searches (fill, layout, stock) use small inputs and assert a relation, not a duration.
- One behaviour per test; name it after what the user sees.

## Release

- Every change that reaches users has a changeset (`pnpm changeset`).
- "Release" workflow (manual): tests, `changeset version`, commit, one tag and GitHub Release per app.
- "Desktop build" workflow (manual, from the tag): builds the installers and attaches them to the release. A tag is never rebuilt with different code: a fix means a new patch release.

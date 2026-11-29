# T10: `apps/desktop`: Tauri 2 app with a small bundle

## Goal
The same UI as the website, as a small desktop app (PLAN.md 2.4: the user's criterion is a small bundle).

Deps: `@tauri-apps/cli` 2, `@tauri-apps/api` 2, Rust stable. It loads `apps/web`'s build (`frontendDist: ../web/dist`, `devUrl` = the web dev server).

## Rust side (`src-tauri/`), kept minimal
- A command `dictionary_root() -> String`: returns the configured `DICTIONARY_PATH` (from app settings, default `~/Documents/b-analysis-data/dictionary`).
- Serve the dictionary to the UI with the `asset:` protocol scoped to that folder only (Tauri `assetProtocol.scope`), so the web app's `createHttpReader(convertFileSrc(root))` works unchanged.
- A settings window or menu entry to choose the dictionary folder (`dialog` plugin).
- No other plugins. No updater for now.

## Web side
- `apps/web` gets a `platform.ts` that detects `window.__TAURI_INTERNALS__` and picks the DataSource base URL. That is the only desktop-specific code in the web app.

## Bundle size
- Release profile: `opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`.
- The dictionary and the cache are **never** bundled.
- Target: macOS `.dmg` under 10 MB. Report the actual size.

## Done when
- `pnpm -F desktop dev` opens the app showing the fixture dictionary.
- `pnpm -F desktop build` produces a `.app`/`.dmg` on macOS. Its size is printed in the task report.
- Changing the dictionary folder in settings reloads the data.

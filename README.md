# Toolbox

Personal local-first apps in one pnpm monorepo. Every app is a plain web app (React 19, Vite, Tailwind v4) that also runs as a desktop app through one shared Tauri 2 shell.

## Layout

The repository is organized by product, then by package:

```
comptes/
  web/              @toolbox/comptes        bank extract analysis (OFX), see comptes/web/README.md
  core/             @toolbox/comptes-core   accounts domain + analyze CLI
patrons/
  web/              @toolbox/patrons        2D templates printed at 1:1 scale
b-analysis/         stock events dictionary + viewer, see b-analysis/README.md
  web/              @toolbox/b-analysis     the viewer (keeps its own React 18 / Tailwind 3 UI)
  cli/              @toolbox/b-analysis-cli `bana` CLI (tsx)
  core/ fmp/ …      @toolbox/b-analysis-*   its libraries
cnc/                CNC G-code templates + GRBL control, see cnc/README.md
  web/              @toolbox/cnc            block editor, machine panel, phone pendant
  core/             @toolbox/cnc-core       compiler, grid math, GRBL protocol
desktop/
  shell/            @toolbox/desktop        launcher page + Tauri shell (src-tauri)
shared/             generic packages, usable by any product
  theme/            @toolbox/theme          design tokens, light/dark, palettes, React picker, Vite boot plugin
  platform/         @toolbox/platform       web vs desktop differences (print, downloads)
  boundaries/       @toolbox/boundaries     layer rule checker used by architecture tests
  ofx/              @toolbox/ofx            OFX parser
  rules/            @toolbox/rules          declarative rule engine
  merchant-lookup/  @toolbox/merchant-lookup  online merchant identification and logos
```

A package belongs to a product until a second product needs it; then it moves to `shared/`.

### Inside an app: by feature

```
src/
  app/        composition root: App, main, shell components (may import everything)
  features/   one folder per feature; never imports another feature
  entities/   domain building blocks shared by features (e.g. category, merchant)
  shared/     ui kit, i18n, store, helpers; imports nothing above it
```

Each app has `test/architecture.test.ts` calling `checkBoundaries()` from `@toolbox/boundaries` with its layer rules, so a forbidden import fails the tests. Patrons uses `app/`, `sheet/` (model and SVG renderer) and `templates/<id>/`.

## Commands

```sh
pnpm install
pnpm dev                  # launcher http://localhost:5170 + every app on its own port
pnpm dev:comptes          # one app only (5180)
pnpm dev:patrons          # (5181)
pnpm dev:b-analysis       # (5182)
pnpm dev:cnc              # (5183)
pnpm bana status          # B-Analysis CLI
pnpm test && pnpm typecheck

pnpm desktop              # Tauri dev: one window, launcher + Apps menu (⇧⌘H = home)
pnpm desktop:build        # one installer containing every app
pnpm desktop:app dev patrons      # one app as its own desktop app
pnpm desktop:app build comptes    # its own installer (dev.toolbox.comptes)
```

Desktop builds need Rust (`rustup`). Add `--no-bundle` to a build to get only the binary.

## Theme

Every app stylesheet starts with:

```css
@import 'tailwindcss';
@import '@toolbox/theme/theme.css';
```

and its `vite.config.ts` adds `toolboxTheme()` from `@toolbox/theme/vite`, which inlines a boot script that applies the saved mode and palette before first paint.

- **Tokens** live in `shared/theme/src/themes.css`: neutrals per mode (`:root`, `:root.dark`), accents per palette (`:root[data-theme='…']`). Tailwind colors map to them: `bg-bg`, `text-fg`, `text-muted`, `bg-surface`, `border-line`, `bg-accent`, `from-accent to-accent-2`, `text-accent-fg`…
- **Utilities**: `glass`, `glass-subtle`, `btn`, `btn-primary`, `field`.
- **New palette**: add a light and a dark block to `themes.css` and an entry to `THEMES` in `themes.ts` (a test checks both exist).
- **Runtime**: `useTheme()` and `<ThemeSwitcher />` from `@toolbox/theme/react`, or `setPrefs({ mode, theme })` from `@toolbox/theme`. Prefs are stored under `toolbox-theme`; in the bundled desktop app all apps share one origin, so a change in one window applies to all of them.

## Desktop shell

Apps are discovered, not registered: every `<product>/web/package.json` with a `toolbox` field is an app, its id being the product folder name.

```json
"toolbox": { "name": "Patrons", "description": "…", "port": 5181 }
```

The same rule runs in the launcher (`import.meta.glob`), the Node scripts (`scripts/lib.mjs`: `dev-all.mjs` starts every dev server, `assemble.mjs` builds the launcher at `dist/` and each app with base `/<id>/` at `dist/<id>/`) and the Rust build script (`src-tauri/build.rs`, which feeds the native Apps menu). A test checks that the JS and Node discoveries agree.

Per-app desktop builds reuse the same Rust shell: `scripts/app.mjs` passes a `--config` override (product name, identifier, dev URL, frontend dist, window title). The Apps menu only appears in the all-in-one shell.

The shell exposes `print_page`, plus the B-Analysis dictionary commands (`src-tauri/src/dictionary.rs`). `print_page` exists because `window.print()` does nothing in the macOS webview; apps call `printPage()` from `@toolbox/platform`, which falls back to `window.print()` on the web.

The CNC hub (`src-tauri/src/cnc/`) owns the GRBL serial port and streams jobs from Rust, so a job survives UI disconnects: the webview uses `cnc_send`, `cnc_snapshot`, `cnc_data_load`, `cnc_data_save` and listens to the `cnc` event, while `cnc_server_start`/`cnc_server_stop`/`cnc_server_info` run a token-guarded LAN server (port 8765, `/api/data`, `/api/ws`, static app under `/cnc/` or `/`) for phones. Data lives in `cnc.json` in the app data dir, or in a `data` folder next to the executable (portable mode).

## Adding an app

1. Create `<id>/web` with `package.json` named `@toolbox/<id>` and a `toolbox` field (name, description, unique port), a Vite config using `toolboxTheme()`, `server: { port: pkg.toolbox.port, strictPort: true }` and `base: process.env.TOOLBOX_BASE ?? '/'`, and `public/favicon.svg`.
2. Import `@toolbox/theme/theme.css` in its stylesheet; use `import.meta.env.BASE_URL` for public assets referenced from code.
3. Show a back link to `launcherUrl()` from `@toolbox/platform` when it is defined: the launcher passes its own URL when it opens an app (kept per tab in `sessionStorage`), and it stays undefined when the app runs on its own.
4. Organize `src/` by feature and add `test/architecture.test.ts`.
5. Add a `dev:<id>` script to the root `package.json` if useful. Nothing to change in `desktop/`.

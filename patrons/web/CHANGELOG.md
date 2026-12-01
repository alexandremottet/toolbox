# @toolbox/patrons

## 0.2.1

### Patch Changes

- Updated dependencies [f00291b]
  - @toolbox/platform@0.2.1

## 0.2.0

### Minor Changes

- a742855: Turn the repository into the Toolbox monorepo hosting several apps.

  - Rename the `@comptes/*` scope to `@toolbox/*` and lay the repository out by product: `comptes/web` and `comptes/core`, `patrons/web`, `desktop/shell`, and generic packages under `shared/`.
  - Organize app sources by feature (`app/`, `features/`, `entities/`, `shared/`), with layer rules checked by tests through the new `@toolbox/boundaries` package.
  - `@toolbox/theme`: shared design tokens with light/dark modes and five palettes, Tailwind utilities, `useTheme` and `ThemeSwitcher`, and a Vite plugin that applies the saved theme before first paint.
  - `@toolbox/platform`: printing and downloads that work both on the web and in the desktop shell.
  - `@toolbox/patrons`: new app printing 1:1 2D templates (flat bracket, mirrored flat bracket, gusset bracket gauge) with parameters, preview, print and SVG export.
  - `@toolbox/desktop`: launcher and Tauri 2 shell, either one desktop app with an Apps menu for every app, or one desktop app per app; apps are discovered from the `toolbox` field of each `<product>/web/package.json`.
  - `@toolbox/comptes`: uses the shared theme (palette picker in Settings); the previously saved light/dark choice is kept.

### Patch Changes

- Updated dependencies [a742855]
  - @toolbox/theme@0.2.0
  - @toolbox/platform@0.2.0

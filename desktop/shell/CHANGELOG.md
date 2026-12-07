# @toolbox/desktop

## 0.7.1

### Patch Changes

- 4bb31b8: CNC desktop: the window that follows another machine stayed on "Chargement…"; it now shows the monitor.

## 0.7.0

### Minor Changes

- 521a3ae: CNC: a program made of several .nc files shows its 3D view one file at a time, following the file being cut, in the machine panel and on the monitor.

## 0.6.0

### Minor Changes

- 58a1163: CNC desktop: "Rechercher sur le réseau" finds the CNC apps of the same network to follow. Nothing is announced or searched while a VPN is up.
- 01098f3: CNC desktop: "Suivre une machine" under "Accès distant". Enter the IP address and monitor code of another computer once; it is remembered and its monitor opens in a window of the app.
- e51522a: CNC: follow a running job from another computer. "Accès distant" gives a monitor code and address; the page shows the program, its progress, run time, position and 3D view, with one stop button. The hub refuses any other command from a monitor. The server can start with the app.
- 5442d4d: CNC: time left of the running program, in the Programme panel and on the monitor. A program that already ran to its end gives the time of its last run from the current line (pauses excluded); otherwise the estimate, corrected by the pace so far and marked "≈".

## 0.5.0

### Minor Changes

- 1bf47fe: CNC: the Programme panel shows a stopwatch of the run, live while the job runs and kept after it ends until another starts. Both hubs (browser and desktop) now stamp the start and end time of each job.

## 0.4.0

### Minor Changes

- d64cd3b: Machine options set in Réglages, overridden per project and on the Machine screen (✕ falls back to the level above): pausing a job stops the spindle, and XY moves keep the current Z instead of lifting to the top. Both are on by default.
- ecb8ca0: Resume a program part way: in the Programme panel, "Reprendre à partir d’ici…" lets you drag the 3D timeline to the restart point (tool change and M0 marks, elapsed / remaining time, arrow keys step one move), shows the tool to mount, the warnings and the preamble, then starts the job from there. `resumeFrom` (cnc-core) rebuilds the modal state (units, plane, WCS, feed, spindle, coolant, tool, position) and writes a safe approach: lift with G53, rapid to X Y, spindle on and dwell, slow plunge, restore the feed. `job.start` and `JobInfo` gain optional `startLine` and `preamble` (TS and Rust hubs), so progress and the live 3D view stay right on every client.

## 0.3.1

### Patch Changes

- f00291b: Fix missing dialog while exporting settings
- Updated dependencies [f00291b]
  - @toolbox/platform@0.2.1

## 0.3.0

### Minor Changes

- c83d92c: add jog options

## 0.2.1

### Patch Changes

- 7b2c35a: Axis direction settings, since-home positions and a Windows jog lag fix.

  - Réglages: new "Sens des axes (GRBL)" panel. It reads the machine settings (`$$`) and inverts an axis with one checkbox, flipping `$3` and `$23` together so homing still seeks the same switch.
  - Position panel: a button switches the big readout between work position and position since the last homing cycle.
  - Windows desktop: jog and position updates no longer stall up to 1 s. Reads and writes on the cloned COM handle are serialised by Windows and share its timeouts, so the read timeout is now 20 ms and the 1 s write timeout is no longer set there.

## 0.2.0

### Minor Changes

- a742855: Add B-Analysis, moved from its own repository: a dictionary of stock events and the reasons behind each move, and a viewer comparing what articles expected with what happened.

  - `b-analysis/web` keeps its own UI (React 18, Tailwind 3, its own light/dark theme) and gains the Toolbox port, base path and launcher link.
  - Its libraries (`core`, `fmp`, `store`, `quant`, `methods`, `collector`, `analyzer`, `ui`) and the `bana` CLI now live under `b-analysis/` as `@toolbox/b-analysis-*` packages exporting their sources, so Turbo and the tsup builds are gone; the CLI runs with `tsx` (`pnpm bana …`).
  - `@toolbox/desktop`: the shell now reads the B-Analysis dictionary from disk (`dictionary_root`, `set_dictionary_root`, `read_dictionary_file`), replacing the app's own Tauri shell.

- 2132e15: Add CNC: G-code templates built from blocks, a bed hole grid with fixtures, and GRBL 1.1 control over USB from the desktop or a phone.

  - `@toolbox/cnc-core`: types and hub protocol, block-to-G-code compiler (drilling expanded by hand, GRBL has no canned cycles), template params and formulas, grid and fixture math, GRBL status parser and job streamer.
  - `@toolbox/cnc`: projects, global library, React Flow editor with preview and `.nc` export, machine panel, phone pendant view, Web Serial in Chrome/Edge, keyboard and USB keypad shortcuts with confirmation overlays, and a keyboard personalisation page with printable key stickers.
  - `@toolbox/desktop`: the shell hosts the CNC hub: it owns the serial port and `cnc.json`, streams jobs so they survive a phone dropping off, and runs the LAN server for the phone.

- a742855: Turn the repository into the Toolbox monorepo hosting several apps.

  - Rename the `@comptes/*` scope to `@toolbox/*` and lay the repository out by product: `comptes/web` and `comptes/core`, `patrons/web`, `desktop/shell`, and generic packages under `shared/`.
  - Organize app sources by feature (`app/`, `features/`, `entities/`, `shared/`), with layer rules checked by tests through the new `@toolbox/boundaries` package.
  - `@toolbox/theme`: shared design tokens with light/dark modes and five palettes, Tailwind utilities, `useTheme` and `ThemeSwitcher`, and a Vite plugin that applies the saved theme before first paint.
  - `@toolbox/platform`: printing and downloads that work both on the web and in the desktop shell.
  - `@toolbox/patrons`: new app printing 1:1 2D templates (flat bracket, mirrored flat bracket, gusset bracket gauge) with parameters, preview, print and SVG export.
  - `@toolbox/desktop`: launcher and Tauri 2 shell, either one desktop app with an Apps menu for every app, or one desktop app per app; apps are discovered from the `toolbox` field of each `<product>/web/package.json`.
  - `@toolbox/comptes`: uses the shared theme (palette picker in Settings); the previously saved light/dark choice is kept.

### Patch Changes

- 2132e15: Fix the Windows desktop build (Tauri config passed as a file, pnpm spawned through a shell), and turn off Tauri's native file drop so HTML drag and drop works in the apps on Windows.
- Updated dependencies [a742855]
  - @toolbox/theme@0.2.0
  - @toolbox/platform@0.2.0

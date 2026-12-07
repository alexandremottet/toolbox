# @toolbox/cnc

## 0.14.1

### Patch Changes

- 4bb31b8: CNC desktop: the window that follows another machine stayed on "Chargement…"; it now shows the monitor.

## 0.14.0

### Minor Changes

- 521a3ae: CNC: a program made of several .nc files shows its 3D view one file at a time, following the file being cut, in the machine panel and on the monitor.

### Patch Changes

- Updated dependencies [521a3ae]
  - @toolbox/cnc-core@0.13.0
  - @toolbox/cnc-editor@0.9.1

## 0.13.0

### Minor Changes

- 58a1163: CNC desktop: "Rechercher sur le réseau" finds the CNC apps of the same network to follow. Nothing is announced or searched while a VPN is up.
- 01098f3: CNC desktop: "Suivre une machine" under "Accès distant". Enter the IP address and monitor code of another computer once; it is remembered and its monitor opens in a window of the app.
- 5d66261: CNC: run several .nc files as one program. Check the files in "Fichiers .nc" and create a program, or add "Fichier .nc" blocks in the editor; a pause is added where the tool changes.
- e51522a: CNC: follow a running job from another computer. "Accès distant" gives a monitor code and address; the page shows the program, its progress, run time, position and 3D view, with one stop button. The hub refuses any other command from a monitor. The server can start with the app.
- 5442d4d: CNC: time left of the running program, in the Programme panel and on the monitor. A program that already ran to its end gives the time of its last run from the current line (pauses excluded); otherwise the estimate, corrected by the pace so far and marked "≈".

### Patch Changes

- Updated dependencies [5d66261]
- Updated dependencies [e51522a]
- Updated dependencies [5442d4d]
  - @toolbox/cnc-core@0.12.0
  - @toolbox/cnc-editor@0.9.0

## 0.12.0

### Minor Changes

- 1bf47fe: CNC: pressing Escape twice cancels the command in progress (origin search, jog, manual move or program), and a new key action "Choisir un modèle ou un programme" lists templates and imported programs together.
- 1bf47fe: The homing speeds ($25 seek, $24 feed) can be changed from Réglages. Machine coordinates can be shown from the home (0 0 at the home, positive) instead of GRBL's negative values; display only.
- 1bf47fe: CNC: the Programme panel shows a stopwatch of the run, live while the job runs and kept after it ends until another starts. Both hubs (browser and desktop) now stamp the start and end time of each job.

### Patch Changes

- 9542eab: No change in behaviour. The CNC machine panel, the keyboard shortcuts and the core data and types modules are split into smaller files, and B-Analysis is built with Vite 8. Tests no longer depend on the speed of the machine, and CI runs them on every push.
- Updated dependencies [1bf47fe]
- Updated dependencies [1bf47fe]
- Updated dependencies [1bf47fe]
- Updated dependencies [9542eab]
  - @toolbox/cnc-core@0.11.0
  - @toolbox/cnc-editor@0.8.5

## 0.11.2

### Patch Changes

- 1c3db8d: No change in the app: this release exists so the desktop build runs on a tag whose tests pass on CI.

## 0.11.1

### Patch Changes

- 11b40e5: "Aller au 0 0 du travail" works from the origin set by hand on the jig corner hole again: it rapids to the stock corner in work coordinates and zeroes X Y there, instead of recomputing G54 from the grid. Pressed twice with the origin untouched, it only goes back to X0 Y0. Pointings imported without a work zero offset use the stock corner nearest the hole.
- Updated dependencies [11b40e5]
  - @toolbox/cnc-core@0.10.1
  - @toolbox/cnc-editor@0.8.4

## 0.11.0

### Minor Changes

- d64cd3b: Machine options set in Réglages, overridden per project and on the Machine screen (✕ falls back to the level above): pausing a job stops the spindle, and XY moves keep the current Z instead of lifting to the top. Both are on by default.
- ecb8ca0: Resume a program part way: in the Programme panel, "Reprendre à partir d’ici…" lets you drag the 3D timeline to the restart point (tool change and M0 marks, elapsed / remaining time, arrow keys step one move), shows the tool to mount, the warnings and the preamble, then starts the job from there. `resumeFrom` (cnc-core) rebuilds the modal state (units, plane, WCS, feed, spindle, coolant, tool, position) and writes a safe approach: lift with G53, rapid to X Y, spindle on and dwell, slow plunge, restore the feed. `job.start` and `JobInfo` gain optional `startLine` and `preamble` (TS and Rust hubs), so progress and the live 3D view stay right on every client.
- 9eafcd8: Machine panel buttons and keyboard shortcuts now share one action registry: go to zero, go to, set work coordinate, cancel jog and grid hole can be bound to keys. A key can open a list at each press (axes for zero / go to zero, imported .nc programs).
- 0acc53d: "Aller au 0 0 du travail": a Prépa job now carries its work zero (the stock corner its jig locates, as an offset from the jig corner hole, `workZero` in the pointing meta). In the CNC app, the Programme panel shows the job with one button that sets G54 XY on that hole plus the offset and rapids to X0 Y0, nothing to type; it replaces "Aller au coin du brut" and is also a key action (`workZero`). Fusion .nc files can be attached to the job (`jobFiles`, by file name) and are run from there. Prépa: the "Travail" step exports the job even without screws (jig + clamps), pointing points and the layout DXF are now relative to that work zero, and the Fusion setup origin goes on that stock corner.

### Patch Changes

- Updated dependencies [d64cd3b]
- Updated dependencies [ecb8ca0]
- Updated dependencies [9eafcd8]
- Updated dependencies [0acc53d]
  - @toolbox/cnc-core@0.10.0
  - @toolbox/cnc-editor@0.8.3

## 0.10.1

### Patch Changes

- 04ad627: Now 3D View is Orthogonal by default

## 0.10.0

### Minor Changes

- 1c50c8b: Now current machine pos is displayed on prgram preview

## 0.9.1

### Patch Changes

- f00291b: Fix missing dialog while exporting settings
- Updated dependencies [f00291b]
  - @toolbox/cnc-core@0.9.1
  - @toolbox/platform@0.2.1
  - @toolbox/cnc-editor@0.8.2

## 0.9.0

### Minor Changes

- 607de69: CNC: import and run G-code files (.nc) from a CAM post-processor for GRBL (Fusion's "Grbl" post). The new "Fichiers .nc" tab imports several files at once (same name replaces), keeps them on the device (IndexedDB), and lists tools, line count, estimated time, cut zone and the checks: G10, G92 and G55–G59 (they would override the work origin set by hand), G28/G30, G53, inches, codes GRBL refuses (M6, canned cycles…), tool changes without M0, plunge without spindle, and Fusion setup sheets without code (their tool diameters fill in the operation files). A 3D view (three.js, loaded on demand) shows rapids and cuts with a simulation slider, and in the Programme panel follows the running job: machined part in the accent colour, tool at the machine position. `analyzeGcode` in cnc-core parses the GRBL dialect (arcs in G17/G18/G19, helical, R or IJK, G20/G91).
- 607de69: CNC: with a Prépa pointing chosen in the Programme panel, the stock corner is shown in work coordinates and "Aller au coin du brut" lifts Z and rapids to it.

### Patch Changes

- Updated dependencies [607de69]
  - @toolbox/cnc-core@0.9.0
  - @toolbox/cnc-editor@0.8.1

## 0.8.0

### Minor Changes

- Number field arrows, typed coordinates and "Aller à".

  - Every number field (settings, block fields, template parameters) has ▲ / ▼ buttons that repeat when held; the arrow keys step it too, Shift ×10. A formula field is left alone.
  - Machine → Position: click a work coordinate to type it; the current position takes that value (`G10 L20 P1`).
  - Machine → "Aller à": type X / Y / Z work coordinates (an empty axis does not move) and rapid there after a confirmation; X/Y moves lift Z near the machine top first.

- 622193a: Add Prépa CNC: stock, locating jig (3MF) and pointing program prep, sharing programs with the CNC app.

### Patch Changes

- Updated dependencies
- Updated dependencies [622193a]
  - @toolbox/cnc-core@0.8.0
  - @toolbox/cnc-editor@0.8.0

## 0.7.0

### Minor Changes

- f8beb82: New editor blocks for homing and fixtures, and a Z probe block that asks for confirmation.

  - Palpage Z: stops the spindle, pauses so the plate can be laid under the tool, probes and sets Z0 (plate bottom), then pauses again so it can be removed. Each pause is confirmed from the keyboard.
  - Program pauses (`M0` from Palpage Z or Pause) show a full-screen overlay with the block's message; Entrée or the Pause / reprise key resumes, the Arrêt key stops. Pause messages are now sent as `(MSG, …)` so GRBL echoes them.
  - New "Home machine" block: `$H` inside a program, the G54 work origin is kept. A homing cycle run from a program now also updates the recorded machine home.
  - New "Équerre / gabarit" block: rapids to the fixture's reference corner (its dx, dy from the current X0 Y0) and makes it X0 Y0. "Utiliser le 0 du gabarit" goes to the fixture's own zero instead, when it has one (warning and reference corner otherwise). N° 0 makes the current position X0 Y0 without moving.
  - Réglages → Équerres: a fixture can have its own zero ("0 propre"), as an X / Y offset from its reference corner.

- c83d92c: add jog options

### Patch Changes

- Updated dependencies [f8beb82]
- Updated dependencies [c83d92c]
  - @toolbox/cnc-core@0.7.0

## 0.6.0

### Minor Changes

- a48eeb8: Clear a limit alarm and jog off the switch, and a bed grid that follows the machine home on its own.

  - Machine: "Déverrouiller ($X)" becomes "Effacer l’alarme" and works after a limit alarm, as in OpenBuilds: it soft-resets GRBL when in alarm, waits for it to boot, then sends `$X`. Jog then works in any direction to get off the switch; if the alarm comes back as the switch releases, clear it again. A jog pressed during an alarm clears it first. The panel shows which limit switches are pressed.
  - Grid: the app keeps the machine home itself. On connect it reads `$$` and computes the homing position (`$23`, `$27`, `$130`, `$131`); each real `$H` replaces it with the measured position, kept in the data. With "Grille depuis le home machine" (on by default), holes are measured from that home, whatever the G54 work origin is. Off, the origin is the raw MPos, as before.
  - The home corner, and so the direction holes are counted in, follows `$23`. Réglages → grille shows it on a square of the bed; clicking a corner forces it.
  - Machine → "Le trou 1·1 est ici" records the first hole from the current spindle position, instead of typing its distance.
  - Existing data keeps its hole positions: the old raw-MPos origin is converted to a distance from home once the home is known.

### Patch Changes

- Updated dependencies [a48eeb8]
  - @toolbox/cnc-core@0.6.0

## 0.5.0

### Minor Changes

- 1306437: now the app have a btn to reset the machine
- 64f8539: Jog off a limit switch, and a bed grid that follows the machine home on its own.

  - Machine: jog now works in alarm. On a pressed limit switch only the move away from it is allowed (the other buttons are greyed out with the reason). The side comes from the last jog on that axis, else the homing direction (`$23`). The jog soft-resets GRBL after `ALARM:1`/`ALARM:2`, turns hard and soft limits off (`$21=0`, `$20=0`) while the switch is pressed, unlocks (`$X`), then jogs. Limits come back on once the machine is Idle with no switch pressed, or by hand with "Réactiver maintenant".
  - Grid: the app keeps the machine home itself. On connect it reads `$$` and computes the homing position (`$23`, `$27`, `$130`, `$131`); each real `$H` replaces it with the measured position, kept in the data. With "Grille depuis le home machine" (on by default), holes are measured from that home, whatever the G54 work origin is. Off, the origin is the raw MPos, as before.
  - The home corner, and so the direction holes are counted in, follows `$23`. Réglages → grille shows it on a square of the bed; clicking a corner forces it.
  - Machine → "Le trou 1·1 est ici" records the first hole from the current spindle position, instead of typing its distance.
  - Existing data keeps its hole positions: the old raw-MPos origin is converted to a distance from home once the home is known.

### Patch Changes

- Updated dependencies [64f8539]
  - @toolbox/cnc-core@0.5.0

## 0.4.0

### Minor Changes

- 64f8539: Jog off a limit switch, a grid measured from the machine home, and a home-corner picker.

  - Machine: jog now works in alarm. On a pressed limit switch only the move away from it is allowed (the other buttons are greyed out with the reason). The side comes from the last jog on that axis, else the homing direction (`$23`). The jog soft-resets GRBL after `ALARM:1`/`ALARM:2`, turns hard and soft limits off (`$21=0`, `$20=0`) while the switch is pressed, unlocks (`$X`), then jogs. Limits come back on once the machine is Idle with no switch pressed, or by hand with "Réactiver maintenant".
  - Grid: new "Grille depuis le home machine" toggle, on by default. The position where `$H` ends is recorded and kept in the data, and hole positions are distances from it, whatever the G54 work origin is. Off, the origin is the raw MPos, as before. While no home is recorded, the grid origin buttons, the keyboard wizard and the "Origine grille" block refuse to run.
  - Réglages → grille: the Sens X / Sens Y selects are replaced by a square where you click the corner the machine homes to. Holes are counted from that corner, which sets the axis signs.
  - Existing data: the grid now defaults to the home reference. Run a `$H`, click your home corner and enter the distance from home to the first hole.

### Patch Changes

- 512c735: now keyboard sticker are 10mm by default and mac up row are rectangle and not sqaure during printing
- Updated dependencies [64f8539]
- Updated dependencies [512c735]
  - @toolbox/cnc-core@0.4.0

## 0.3.0

### Minor Changes

- 7b2c35a: Axis direction settings, since-home positions and a Windows jog lag fix.

  - Réglages: new "Sens des axes (GRBL)" panel. It reads the machine settings (`$$`) and inverts an axis with one checkbox, flipping `$3` and `$23` together so homing still seeks the same switch.
  - Position panel: a button switches the big readout between work position and position since the last homing cycle.
  - Windows desktop: jog and position updates no longer stall up to 1 s. Reads and writes on the cloned COM handle are serialised by Windows and share its timeouts, so the read timeout is now 20 ms and the 1 s write timeout is no longer set there.

### Patch Changes

- Updated dependencies [7b2c35a]
  - @toolbox/cnc-core@0.3.0

## 0.2.1

### Patch Changes

- a240466: Fix blank window in Windows desktop build: frontendDist is now relative, Tauri no longer parses `C:\...` as a URL.

## 0.2.0

### Minor Changes

- 2132e15: Add CNC: G-code templates built from blocks, a bed hole grid with fixtures, and GRBL 1.1 control over USB from the desktop or a phone.

  - `@toolbox/cnc-core`: types and hub protocol, block-to-G-code compiler (drilling expanded by hand, GRBL has no canned cycles), template params and formulas, grid and fixture math, GRBL status parser and job streamer.
  - `@toolbox/cnc`: projects, global library, React Flow editor with preview and `.nc` export, machine panel, phone pendant view, Web Serial in Chrome/Edge, keyboard and USB keypad shortcuts with confirmation overlays, and a keyboard personalisation page with printable key stickers.
  - `@toolbox/desktop`: the shell hosts the CNC hub: it owns the serial port and `cnc.json`, streams jobs so they survive a phone dropping off, and runs the LAN server for the phone.

- 2132e15: Keyboard workflows for the bed grid, templates and step-by-step runs.

  - "Origine depuis la grille" shortcut (default G): type hole X, hole Y, pick the fixture with the arrows, then G54 XY is set there and the machine moves to it.
  - "Choisir un modèle" shortcut (default T): list of every template, arrows, Enter, then param entry and launch.
  - "Projet pas à pas" shortcut (default P): pick a project and a template, then each block runs as its own job, shown full screen with its G-code; Enter starts the next block, Échap stops or leaves with the spindle off.
  - New "Origine grille" block: sets G54 XY on a bed hole plus a fixture (by number) inside a program, formulas allowed.
  - Personnalisation: drag a key onto another to swap their actions, colours and texts (or use "Déplacer vers une autre touche…"), and edit an existing action from the key panel or the shortcut table.

### Patch Changes

- Updated dependencies [2132e15]
- Updated dependencies [2132e15]
- Updated dependencies [a742855]
  - @toolbox/cnc-core@0.2.0
  - @toolbox/theme@0.2.0
  - @toolbox/platform@0.2.0

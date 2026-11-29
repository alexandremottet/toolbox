# CNC

G-code templates built from blocks, a bed grid, and GRBL 1.1 control over USB, from the desktop or a phone.

- `core/` `@toolbox/cnc-core`: types and the hub protocol (`src/types.ts`), the block-to-G-code compiler (GRBL has no canned cycles, so drilling is expanded by hand), grid and fixture math, and the GRBL status parser.
- `web/` `@toolbox/cnc`: projects, global library, React Flow editor, preview, `.nc` export, machine panel, and the phone pendant view.
- Hub (desktop only): `desktop/shell/src-tauri/src/cnc/`. It owns the serial port and the data file, and streams jobs, so a job continues if the phone drops off. It also runs the LAN server.

## Grid and origin

The app keeps the machine home itself; nothing is typed by hand. On connect it reads `$$`: the home corner comes from the homing direction (`$23`, holes are counted away from it, which gives the axis signs), and the homing position from `$23`, `$27`, `$130`, `$131`. Each real `$H` replaces that computed position with the measured one, kept in the data. With "Grille depuis le home machine" on (default), hole positions are distances from that home, so the grid never depends on G54; off, the origin is the raw MPos of hole (base, base). Machine → "Le trou 1·1 est ici" records the first hole from the current position. Réglages → grille shows the corner on a square; clicking a corner forces it instead of following `$23`. Data saved before this keeps its hole positions: the old MPos origin is converted once the home is known. An équerre is a fixture with a signed offset (dx, dy). Machine → "Origine depuis la grille" with hole X, hole Y and a fixture sends `G10 L2 P1 X… Y…` (work offset G54). In a template, the "Origine grille" block does the same inside the program (hole X, hole Y, fixture number, 0 = none; formulas allowed, so they can be launch params), then rapids to X0 Y0.

## Off a limit switch

Jog works in alarm. On a pressed switch (`Pn:X`…, or the last jogged axis after `ALARM:1`) only the move away from it is allowed: the side is the last jog direction on that axis, else the homing side (`$23`). The jog soft-resets GRBL if the alarm needs it, turns hard and soft limits off (`$21=0`, `$20=0`) while the switch is pressed, unlocks (`$X`), jogs, and turns them back on once the machine is Idle with no switch pressed ("Réactiver maintenant" does it by hand).

## USB from the browser

In Chrome/Edge on a computer, Web Serial drives the GRBL port directly (Machine → "Autoriser un port USB…"); the job is streamed by the tab, so keep it open. Firefox and Safari have no Web Serial, and nothing on iOS (WebKit has neither WebUSB nor Web Serial), so iPhone = wifi or Personal Hotspot over USB.

## Keyboard

Réglages → Clavier maps keys (physical position, AZERTY-safe; USB keypads/macro pads work) to jog, step, home, unlock, probe, zero, pause/reprise, arrêt, "lancer un modèle", "choisir un modèle" (list of every template, ↑/↓, Enter, then params and Enter to run), "projet pas à pas" (pick a project then a template; each block runs as its own job, shown full screen, Enter for the next one; Échap stops or leaves with M5), or "origine depuis la grille" (type hole X, Enter, hole Y, Enter, pick the équerre with ↑/↓, Enter: sets G54 XY and moves there). Drag a key onto another in Personnalisation (or use "Déplacer vers une autre touche…") to swap their actions, colours and texts. Bindings marked "confirmation" need two presses: the first shows a full-screen overlay of what will run. Stop and pause never ask.

## Phone

The desktop app has Accès téléphone → Démarrer. Scan the QR code. Every request carries the token, and the server stops when you click Arrêter.

- **Wifi**: same network as the desktop.
- **USB, Android**: turn on USB tethering ("Partage de connexion USB") and use the URL of the new interface. Or run `adb reverse tcp:8765 tcp:8765` and open `http://localhost:8765/cnc/?token=…`.
- **USB, iPhone**: Personal Hotspot over USB, then use the URL of that interface.

In dev, the hub serves `cnc/web/dist`, so build it first with `TOOLBOX_BASE=/cnc/ pnpm --filter @toolbox/cnc build`. Use `/` for the standalone `pnpm desktop:app dev cnc`.

## Data

Plain web uses IndexedDB, with export only and no machine control. On desktop the data lives in `cnc.json` in the app data folder. **Portable on Windows**: put a `data` folder next to the exe (a `--no-bundle` build), and the data goes there. Saves check the revision, so a change made elsewhere is reloaded instead of being overwritten.

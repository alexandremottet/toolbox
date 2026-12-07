# CNC

G-code templates built from blocks, a bed grid, and GRBL 1.1 control over USB, from the desktop or a phone.

- `core/` `@toolbox/cnc-core`: types and the hub protocol (`src/types.ts`), the block-to-G-code compiler (GRBL has no canned cycles, so drilling is expanded by hand), grid and fixture math, and the GRBL status parser.
- `editor/` `@toolbox/cnc-editor`: reusable block editor (`TemplateEditor` with `template`, `settings`, `onChange(graph, params)`, `onBack`), number inputs, and `styles.css` (CNC tokens + shared classes, imported by every CNC app after `tailwindcss`; it carries its own `@source`).
- `web/` `@toolbox/cnc`: projects, global library, React Flow editor, preview, `.nc` export, machine panel, and the phone pendant view.
- Hub (desktop only): `desktop/shell/src-tauri/src/cnc/`. It owns the serial port and the data file, and streams jobs, so a job continues if the phone drops off. It also runs the LAN server.

## Grid and origin

The app keeps the machine home itself; nothing is typed by hand. On connect it reads `$$`: the home corner comes from the homing direction (`$23`, holes are counted away from it, which gives the axis signs), and the homing position from `$23`, `$27`, `$130`, `$131`. Each real `$H` replaces that computed position with the measured one, kept in the data. With "Grille depuis le home machine" on (default), hole positions are distances from that home, so the grid never depends on G54; off, the origin is the raw MPos of hole (base, base). Machine → "Le trou 1·1 est ici" records the first hole from the current position. Réglages → grille shows the corner on a square; clicking a corner forces it instead of following `$23`. Data saved before this keeps its hole positions: the old MPos origin is converted once the home is known. An équerre is a fixture with a signed offset (dx, dy). Machine → "Origine depuis la grille" with hole X, hole Y and a fixture sends `G10 L2 P1 X… Y…` (work offset G54). In a template, the "Origine grille" block does the same inside the program (hole X, hole Y, fixture number, 0 = none; formulas allowed, so they can be launch params), then rapids to X0 Y0.

## Off a limit switch

Same as OpenBuilds: "Effacer l’alarme" soft-resets GRBL when it is in alarm (after a limit alarm it ignores every line until then), waits for the boot banner, then sends `$X`. Jog then works in any direction. A switch that is still pressed re-triggers the alarm as it releases: clear it again. A jog pressed during an alarm clears it first, then jogs.

## USB from the browser

In Chrome/Edge on a computer, Web Serial drives the GRBL port directly (Machine → "Autoriser un port USB…"); the job is streamed by the tab, so keep it open. Firefox and Safari have no Web Serial, and nothing on iOS (WebKit has neither WebUSB nor Web Serial), so iPhone = wifi or Personal Hotspot over USB.

## Keyboard

Réglages → Clavier maps keys (physical position, AZERTY-safe; USB keypads/macro pads work) to jog, step, home, unlock, probe, zero, pause/reprise, arrêt, "lancer un modèle", "choisir un modèle" (list of every template, ↑/↓, Enter, then params and Enter to run), "projet pas à pas" (pick a project then a template; each block runs as its own job, shown full screen, Enter for the next one; Échap stops or leaves with M5), or "origine depuis la grille" (type hole X, Enter, hole Y, Enter, pick the équerre with ↑/↓, Enter: sets G54 XY and moves there). Drag a key onto another in Personnalisation (or use "Déplacer vers une autre touche…") to swap their actions, colours and texts. Bindings marked "confirmation" need two presses: the first shows a full-screen overlay of what will run. Stop and pause never ask.

## Phone

The desktop app has Accès téléphone → Démarrer. Scan the QR code. Every request carries the token, and the server stops when you click Arrêter.

- **Wifi**: same network as the desktop.
- **USB, Android**: turn on USB tethering ("Partage de connexion USB") and use the URL of the new interface. Or run `adb reverse tcp:8765 tcp:8765` and open `http://localhost:8765/cnc/?token=…`.
- **USB, iPhone**: Personal Hotspot over USB, then use the URL of that interface.

## Monitor

Another computer follows the job with `http://<ip>:8765/?monitor=<code>`. The code (8 characters, no 0/O/1/I) is generated once and kept in `cnc-hub.json` next to `cnc.json`, with the "start with the app" switch. The page is the same web app: `?monitor=` makes `createLink` build a remote link with `role: 'monitor'`, and `App` renders `MonitorPage` alone, without the data, machine and keyboard providers. The role is decided by the hub, not by the page: a monitor key gets 403 on `/api/data`, may read `/api/job` (the streamed lines, kept after the job ends), and over the websocket only `job.stop` is accepted. In the desktop app, "Suivre une machine" keeps the machines in `localStorage` (`cnc-machines`) and opens that address in a Tauri window loaded from the hub itself, so the page always matches the hub version and needs no CORS. The window is outside every capability: no IPC.

**Discovery and VPN.** A hub whose server runs announces itself over mDNS (`_toolbox-cnc._tcp`, IPv4, private addresses only); the monitor code is never announced. "Rechercher sur le réseau" browses for 2.5 s on demand. `discovery::vpn` decides from the interface list, so it sees a VPN client on this computer (WireGuard, OpenVPN, Tailscale, corporate clients…) but not a VPN carried by the router, which no interface shows. A tunnel left configured but down after a disconnect does not count. The guard is rechecked every 5 s while announcing, and at each search.

**Files of a program.** `job.start` may carry `sections` (`{ name, start, count }` in streamed line numbers, from `programSections`), one per Fichier .nc block. The hub keeps them with the lines and gives them back in `/api/job`, so the monitor can show one file at a time without knowing the template. A resumed job sends none.

**Time left.** The Rust hub times each job on a clock that stops while GRBL reports Hold or Door (`JobInfo.activeMs`). When the job reaches its last line, the time at up to 200 evenly spaced lines is stored under a hash of the streamed lines in `cnc-runs.json`. The next run of the same lines gets that profile from `/api/job` (`cnc_job_program` on desktop), and `remainingMs` (cnc-core) reads the time left off it. Without a profile it scales the `analyzeGcode` estimate by the pace measured so far, between ×0.5 and ×4, once 10 s of program are done. The in-tab hub (Web Serial, simulator) records nothing, so it always estimates.

`HubSnapshot.now` is the hub clock, so the run time is right on a computer whose clock differs.

In dev, the hub serves `cnc/web/dist`, so build it first with `TOOLBOX_BASE=/cnc/ pnpm --filter @toolbox/cnc build`. Use `/` for the standalone `pnpm desktop:app dev cnc`.

## Simulated machine (dev only)

`pnpm --filter @toolbox/cnc dev`, then open `http://localhost:5183/?sim` (remembered for the next loads, `?sim=0` or "Quitter la simulation" turns it off). `VITE_CNC_SIM=1` forces it, e.g. for the vite server the desktop dev shell loads. Machine → port "Simulateur GRBL" → Connecter. `GrblSim` (cnc-core) answers byte for byte like GRBL 1.1 behind the Web Serial link, so the in-tab `GrblHub` and the whole UI run for real; the Rust hub is not involved and data stays in IndexedDB, never in `cnc.json`.

Settings are a hobby router: homing to + (`$22=1`, `$23=0`, `$27=2`), soft and hard limits on, travel 300×300×80, max rates 3000/3000/1000 mm/min, so it boots in alarm and `$H` lands at MPos −2,−2,−2. It runs a 15-block planner (`ok` when a line enters it), straight moves and arcs at feed without acceleration, G10 L2/L20, G92, M0 hold, `$J=` with error:15 past soft limits, probe plate at MPos Z −60, ALARM:3 on reset during motion, and a critical alarm ignores lines until a soft reset. It refuses the codes GRBL refuses (M6, G81…). The amber SIMULATION panel sets the speed (×1 to ×100) and injects faults: limit switch, soft limit, error:20 on the next line, probe without contact, power cycle, unplugged cable. It is not a fidelity check of timing or the planner; the production build contains none of it.

## Data

Plain web uses IndexedDB, with export only and no machine control. On desktop the data lives in `cnc.json` in the app data folder. **Portable on Windows**: put a `data` folder next to the exe (a `--no-bundle` build), and the data goes there. Saves check the revision, so a change made elsewhere is reloaded instead of being overwritten.

Projects export to `<name>.cncproj.json` (`{ kind: "cnc-project", version: 1, project }`) and import from Projets; an imported project replaces the one with the same id, else is added. The file goes through the same normalizer as `normalizeData`.

Programs travel between Prépa CNC and the CNC app as `<name>.cncprog.json` (`{ kind: "cnc-program", version: 1, program, meta? }`, `exportProgramFile` / `parseProgramFile`). A program of kind `pointing` carries its `origin` (Prépa project, generation date, screws signature) and `meta` (reference hole, thickness, stock, screws, pitch). In the CNC app, Pointages lists them (`data.pointings`, meta in `data.pointingMeta`); re-importing the same Prépa project replaces an unedited pointing (same id, so key bindings keep working) and asks "Garder ma version / Remplacer / Garder les deux" when it was edited. Other programs go to the library. Key bindings reach a pointing with `runTemplate` and `scope: "pointings"`.

A Prépa job's work zero is the stock corner its jig locates: `meta.workZero` is that corner as an offset from the jig corner hole `meta.refHole` (machine axes). Pointing points, the layout DXF and the Fusion setup WCS all use it. With the job chosen in the Programme panel (or one of its attached .nc files, `jobFiles` by name), "Aller au 0 0 du travail" (key action `workZero`) starts from the origin you set by hand on the jig corner hole: it rapids to the offset in work coordinates and zeroes X Y there (`G10 L20 P1 X0 Y0`), so the stock corner becomes X0 Y0; Z stays with the Z probe. It never recomputes the origin from the grid ("Origine depuis la grille" does that). Pressed again while the WCO is still the one it set, it only rapids to X0 Y0 instead of shifting twice. Pointings imported without `workZero` use the stock corner nearest the hole. A job without screws (jig + clamps) still exports, with an empty program, to carry that origin.

## G-code files (.nc)

"Fichiers .nc" imports G-code from a CAM post-processor for GRBL (Fusion: "Grbl" post, one file per operation). Files stay on the device in IndexedDB (`cnc-nc-index`, text under `cnc-nc:<id>`), not in `cnc.json` (5 MB cap); the phone has its own list. `analyzeGcode` (cnc-core) parses them: toolpath as flat segment arrays tagged with the streamed line index, tools (Fusion's `(T14 D=4 …)` comments; a setup sheet without code gives the diameters to the operation files), estimate, and the checks shown before a run (G10/G92/G55–G59 override the hand-set origin, G28/G30, G53, G20, codes GRBL refuses, tool change without M0, plunge without spindle). A file runs as is from the Programme panel, through the same `job.start` as compiled templates. The 3D view (three.js, lazy-loaded) simulates with a slider, and during the job colours the segments up to `job.acked` (`segmentsDone`) and draws the tool at WPos.

"Reprendre à partir d’ici…" (Programme panel, a .nc file or a compiled program, disabled while a job runs) restarts a program part way, e.g. after a broken tool, a stop or a power loss. Drag the 3D timeline (snapped to line starts so an arc reruns whole; ← → step one move; marks for tool changes and M0; elapsed / remaining time): the view shows the tool there, the panel the lines around, the tool to mount and the warnings. `resumeFrom` (cnc-core) replays the modal state up to that line (G20/21, G17–19, G54–59, G90, G93/94, F, S, M3/4/5, M7/8, T, last X Y Z) as a preamble: `G21 G90` + `G53 G0 Z-1` (or a work `safeZ`), units/plane/WCS, rapid to X Y, spindle with S then `G4 P4`, coolant, rapid to Z+2, `G1` down at 100 mm/min (or the program feed if lower), restore F, then the remaining lines (the inherited G0/G2/G3 is written on the first motion line). It refuses a line in G91 or before X Y are known; a G92 or a probe before the line is not replayed (warning). `job.start` carries `startLine` and `preamble`, echoed in `JobInfo` by both hubs, so every client maps progress back to the file with `jobProgramLine(job)`. `JobInfo` also carries optional `startedAt` and `endedAt` (epoch ms, set by the hub when the job starts and ends), which the Programme panel turns into a stopwatch.

## Layout DXF (Prépa → CAD/CAM)

Détails → "DXF de l’agencement" writes an R12 DXF in mm: X0 Y0 is the grid hole at the jig corner (same zero as the pointing program), or the plan origin without grid. Layers: `ORIGINE`, `BRUT`, `PIECES`, `VIS` (head Ø and drill Ø), `REPERES`. Each mark is where the part's own DXF origin lands, with a line along its rotated X and a label `name #n  X… Y… R…`: rotate the real body by R about its origin, then move it to (X, Y). This holds when the part DXF was exported from a sketch on the component's XY plane. Parts imported before the origin was kept (and rectangles) say "(coin boite)": the mark is the bbox corner.

## Reusing a printed jig (Prépa)

Patron → "Patron existant" lays the stock out for a jig already printed instead of making a new one. Pick the project it was printed for (its style, corner, pitch, hole sizes, the stock corner's offset from the jig corner hole and the arm lengths are copied, so later edits to that project don't move it), or enter the offset and arms by hand ("Saisie manuelle"). In grid mode the stock search (Agencement, Brut minimum, fill with an auto position) only puts the reference corner on a grid hole + that offset; a fixed fill position is snapped onto it, and a stock dragged with snap lands on it. The jig panel warns when the stock is off the jig, shorter than an arm, or on another pitch. No support plate is made for a reused jig. Downloads still work to reprint it. Without grid only its corner (and thickness, relief) is used. Pointing, layout DXF and work zero follow the jig corner hole as before.

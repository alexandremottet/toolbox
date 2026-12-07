# CNC (`@toolbox/cnc`): features

Everything the CNC app offers its user, screen by screen. Labels in quotes are the French labels of the UI. Technical background: [../README.md](../README.md).

Runs as a desktop app (USB), in Chrome / Edge (USB through Web Serial), on a phone (through the desktop), as a read-only monitor on another computer (through the desktop), or as a plain web page (editing and export only).

## Projets and Bibliothèque: G-code programs without writing G-code

- Group templates ("modèles") in projects; keep reusable ones in a global library ("Bibliothèque") and copy them into a project.
- Create, rename, delete projects and templates; notes per project.
- Build a program as a chain of blocks:
  - **Départ**: start of the program, safe Z.
  - **Grille de trous**: a rectangle of bed holes, all or perimeter only, drilled in serpentine order.
  - **Points**: a free list of X Y points.
  - **Perçage / Pointage**: drill or spot the points, with pecks and dwell.
  - **Broche**: spindle on / off and speed.
  - **Déplacement**: move to a position.
  - **Pause**: stop with a message shown full screen until confirmed.
  - **Palpage Z**: stops the spindle, waits for the probe plate, probes, sets Z0, waits for the plate to be removed.
  - **Home machine**: homing inside a program, work origin kept.
  - **Équerre / gabarit**: go to a fixture and make its corner (or its own zero) X0 Y0.
  - **Origine grille**: set the work origin on a bed hole plus a fixture, then go there.
  - **Fichier .nc**: runs an imported .nc file inside the program; several of them make one program out of several files. After each file the program is back in absolute millimetres, spindle off, at the safe Z. A file missing from the device blocks the run.
- Launch parameters ("params") and formulas in any block field: one template serves several sizes, values asked at launch.
- Live result while editing: generated G-code, 2D preview with the current machine position, errors and warnings (missing spindle, unreachable block, drilling after a pause without restart, retract too high…).
- Click a block: its G-code lines and its part of the preview are highlighted.
- Every number field has ▲ / ▼ buttons and arrow-key steps (Shift ×10).
- Export the program as a `.nc` file.
- Export a project to a file and import it on another computer (same project is replaced, a new one is added).
- Machine options per project, overriding the global ones.

## Machine: drive the router

**Connection**
- Pick the port and baud rate, connect, disconnect; status bar with the machine state everywhere in the app.
- "Autoriser un port USB…" in Chrome / Edge.

**Position**
- Large position readout, switchable between work position and position since the last homing.
- Setting "Coordonnées machine" (Réglages): the machine column shows GRBL's raw MPos (negative) or the position since the home (0 0 at the home, positive away from it, "—" while the home is unknown); "Voir depuis home" is hidden in that mode. Display only: commands and the grid never change.
- Click a work coordinate to type its value: the current position takes that value.
- Zero an axis or all axes ("Zéro pièce"); go back to the work zero.
- "Aller à": type X / Y / Z work coordinates and rapid there after confirmation, Z lifted first.

**Moving**
- Jog buttons for X, Y, Z: by steps (choice of step sizes) or continuous while held; cancel jog; jog speeds set in Réglages.
- Homing ("Origine machine"), Z probe ("Palpage Z") on a plate of known thickness.
- "Effacer l'alarme": get out of a limit-switch alarm and jog off the switch; the panel shows which switches are pressed.

**Bed grid**
- The app learns the machine home and its corner from the machine on connect, and from each real homing.
- "Le trou 1·1 est ici": teach the first bed hole from the current spindle position.
- "Origine depuis la grille": give hole X, hole Y and a fixture; the work origin is set there and the machine goes to it.

**Programme: run a job**
- Choose what to run: a project template, a library template (with its parameters), a Prépa pointing, or an imported .nc file.
- Preview before running: G-code, 2D / 3D path, estimated time, alerts to confirm.
- Start, pause / resume, stop. Progress on the G-code and on the 3D view: machined part coloured, tool drawn at the machine position.
- A program made of several .nc files has a 3D view per file: one button per file to preview it before the run; during the run the view follows the file being cut ("en cours", then "fait") and moves to the next one by itself. Picking another file holds until the job changes file.
- Program pauses (tool change, probe plate, message) shown full screen; Enter resumes.
- "Reprendre à partir d'ici…": restart a program part way after a broken tool, a stop or a power cut. Drag the 3D timeline to the restart point (marks for tool changes and pauses, elapsed / remaining time); the app shows the tool to mount and the warnings, then approaches safely and continues.
- Prépa job: "Aller au 0 0 du travail" puts X0 Y0 on the stock corner in one click; the CAM .nc files attached to the job are run from the same panel.
- Stopwatch of the run in the progress line: live while the job runs or is paused, frozen once it is done, stopped or in error, until another job starts. Times come from the hub (`startedAt` / `endedAt`), so a reload or a phone joining mid-job shows the right value; nothing is shown when an older hub sends none.
- Time left, next to the stopwatch ("reste 12:30"): on the desktop app, a program that already ran to its end gives the time its last run still needed from the current line, pauses and tool changes excluded. A program never run before, or a resumed one, gives the G-code estimate corrected by the pace seen so far, marked "≈".
- Leaving the page or quitting the app during a job is blocked or explained; on desktop the job keeps running if the phone or the window drops.

**Options and console**
- Machine options on the control screen: stop the spindle when a job is paused, keep the current Z on XY moves. Each falls back to the project, then to Réglages.
- Console of lines sent and received, with a field to send a command.

## Pointages: programs coming from Prépa CNC

- Import the program file exported by Prépa: listed with its stock, thickness, screws and reference hole.
- Open a pointing in the block editor to adapt it.
- Re-import after a change in Prépa: an untouched copy is replaced silently; an edited one asks "Garder ma version / Remplacer / Garder les deux".
- Other program files go to the library.

## Fichiers .nc: G-code from CAM (Fusion 360 "Grbl" post)

- Import several files at once; a file with the same name is replaced; delete.
- For each file: tools, number of lines, estimated time, cut zone.
- Checks before running: codes that would move the work origin set by hand (G10, G92, G55 to G59), G28 / G30, G53, inches, codes GRBL refuses (M6, canned cycles…), tool change without pause, plunge without spindle.
- A Fusion setup sheet imported alongside gives the tool diameters to the operation files.
- 3D view of rapids and cuts with a simulation slider, orthographic by default.
- Group files into one program: check several files (the number shows the order they will run), name it, "Créer un programme". The program lands in the library and opens in the editor, one Fichier .nc block per file, with a Pause wherever the tool changes from one file to the next. The files are not merged: the program refers to them by name, so reimporting a file updates the program.
- Files stay on the device; the phone has its own list.

## Clavier: run the machine from a keyboard or a USB keypad

- Any key (by physical position, AZERTY-safe) can be bound to: jog, jog step, step / continuous, cancel jog, homing, unlock, Z probe, pause / resume, stop, zero, set a work coordinate, go to the work zero, go to a position, go to a bed hole, run a given template, pick a template, run a given program, pick a program, pick a template or a program from one list, step-by-step project, go to the job 0 0, origin from the grid.
- Dangerous actions ask for a second press on a full-screen overlay; stop and pause never ask; keys are ignored while typing in a field.
- "Choisir un modèle": list of every template, arrows, Enter, type the parameters, Enter to run.
- "Choisir un modèle ou un programme": one list with every template then every imported .nc program, each row marked "Modèle" or "Programme"; a template goes through the parameters, a program through the confirmation. It can have a key of its own; the two separate lists stay available on their own keys.
- Double Échap cancels the command in progress, without any binding: the first press shows "Échap encore pour annuler" (only when something can be cancelled), a second press within 1.5 s cancels. Jog: jog cancel. Origin search ($H): soft reset, the machine ends in alarm and needs "Effacer l’alarme". Program running or paused: stop. Manual move (go to, grid hole, probe): feed hold, then a reset once the machine has stopped, so the position is kept. Idle: nothing. With a list, confirmation or entry open, Échap only closes it. An Échap bound to anything but "Arrêt" keeps its own action and has no double press; with the default "Arrêt" on Échap, a jog or a program stops on the first press as before, and the double press adds the origin search and the manual move.
- "Projet pas à pas": pick a project and a template; each block runs as its own job, shown full screen with its G-code; Enter for the next block, Escape stops with the spindle off.
- "Origine depuis la grille": type hole X, Enter, hole Y, Enter, pick the fixture, Enter.
- A short on-screen display confirms each key action.

## Personnalisation: your keyboard

- Drawing of the keyboard with every bound key.
- Bind by pressing a key; edit or remove a binding from the key or from the shortcut table; identify mode shows which key was pressed without moving the machine.
- Drag a key onto another to swap their actions, colours and texts.
- Key faces: icon or text, globally or per key; custom text.
- Colours: a palette of swatches, automatic colour per action, accent colour of the app.
- Print one sticker per bound key at the chosen size (10 mm by default).

## Réglages

- **Grille du plateau**: hole pitch in X and Y, first index, home corner (read from the machine or picked on a square), "Grille depuis le home machine".
- **Équerres** (fixtures): add, rename, delete; offset from the hole; optional own zero.
- **Sens des axes**: read the machine settings and invert an axis with one checkbox, homing kept consistent.
- **Vitesses de prise d’origine**: read and change the homing seek ($25, fast) and feed ($24, slow) speeds saved in the machine; the field shows the value read back; a slow speed above the fast one is refused.
- **Coordonnées machine** (in the grid section): GRBL (negative) or from the home.
- **Jog et liaison**: jog speeds, step sizes, baud rate.
- **Palpage Z**: plate thickness, slow and fast feed, retract.
- **Comportement machine**: the global machine options.
- **Données**: export and import all the data.

## Accès distant

- On the desktop app: "Démarrer" shows a QR code; scan it and the phone becomes a pendant for the same machine (wifi, or USB tethering).
- Access protected by a token in the address; "Arrêter" closes it.
- "Suivi depuis un autre ordinateur": a code of 8 characters, kept between launches, and the addresses that carry it. It opens the monitor below and nothing else.
- "Démarrer le serveur au lancement de l’application": the machine computer is reachable without a click at the workshop.
- "Suivre une machine" (desktop app): type the name, IP address and monitor code of another computer once; it is remembered on this computer and "Suivre" opens its monitor in a window of the app. "Oublier" removes it. An address or code that cannot be one is refused.
- "Rechercher sur le réseau": lists the CNC apps whose server is running on the same network; "Choisir" fills the name and address (the code is still typed). Only on that click, never in the background. While a VPN is up the search is refused and says which interface; the IP address is typed instead.

## Moniteur: follow a job from another computer

- Opened from "Suivre une machine" in the desktop app, or with the monitor address (`http://<ip>:8765/?monitor=<code>`) in any browser on the same network. No tabs, no data, no keyboard shortcuts.
- Shows the link and machine state, the program name and state, progress (percent and lines), the time left (from the last run of the same program, else an estimate marked "≈") with the expected end time, the run time on the hub clock (right even when the two computers disagree on the time), the work position, and the 3D view of the program with the machined part coloured and the tool at the machine position; a program made of several .nc files is shown one file at a time, on the file being cut. The program comes from the hub, so nothing has to be imported on the monitor.
- "Arrêt d’urgence": one button, confirmed by a second click. It stops the program and the spindle (same as Stop: soft reset, so the machine ends in alarm when it was moving). It does not replace the emergency stop of the machine.
- The hub refuses everything else from a monitor: jog, commands, starting a program, reading or writing the data.

## Simulator (development)

- `?sim` gives a simulated GRBL machine: speed ×1 to ×100 and injected faults (limit switch, soft limit, error on the next line, probe without contact, power cut).

## Where the code is

`src/features/<screen>/` per screen (`projects`, `library`, `editor`, `machine`, `pointings`, `ncfiles`, `keyboard`, `personalize`, `settings`, `phone`, `monitor`, `follow`), `src/shared/` for the machine link and viewers, one test file per feature in `test/`. Logic without UI: [`@toolbox/cnc-core`](../core/FEATURES.md).

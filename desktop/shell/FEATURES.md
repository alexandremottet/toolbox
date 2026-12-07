# Desktop shell (`@toolbox/desktop`): features

Launcher page and the Tauri 2 shell shared by every app.

- Launcher: every `<product>/web` package with a `toolbox` field is listed; no registration. `src/apps.ts`, `test/apps.test.ts`
- One desktop app with all apps and an Apps menu, or one desktop app per product. `scripts/app.mjs`, `scripts/assemble.mjs`
- `print_page` (macOS webview has no `window.print()`), file save for downloads.
- B-Analysis dictionary read from disk. `src-tauri/src/dictionary.rs`
- CNC hub (`src-tauri/src/cnc/`): owns the GRBL serial port and `cnc.json`, streams jobs so they survive a UI disconnect (stamps `startedAt` / `endedAt` on the job), LAN server (port 8765) with two keys: the token of a phone pendant (full control, new at each start) and the monitor code (read-only plus the stop, kept in `cnc-hub.json`); the role is enforced on every request and websocket message (`src-tauri/src/cnc/auth.rs`). `GET /api/job` gives the streamed G-code of the current or last job the profile of its last complete run, and the files the program runs when `job.start` named them. Each job that reaches its end is timed along its lines, holds excluded, and kept by program content in `cnc-runs.json` (last 50 programs, `src-tauri/src/cnc/runs.rs`); `JobInfo.activeMs` is that clock. The server can start with the app. Portable mode: a `data` folder next to the exe.
- Monitor windows (`src-tauri/src/cnc/follow.rs`): `cnc_monitor_open` opens the monitor page of another computer's hub in its own window, after checking the host and code. Those windows have no capability, so the remote page cannot call the app; they close freely while a job runs. `Info.plist` allows plain HTTP on the local network (macOS).
- Discovery (`src-tauri/src/cnc/discovery.rs`): while the LAN server runs, the hub announces `_toolbox-cnc._tcp` over mDNS on its private IPv4 addresses; `cnc_discover` lists the other hubs. Both are off while a VPN is up, rechecked every 5 s: an interface that is up, has an IPv4 address and is point-to-point, named like a tunnel (utun, tun, wg, ppp…) or in 100.64.0.0/10.
- Release: `scripts/release-tags.mjs` tags each app at its version and opens a GitHub Release.

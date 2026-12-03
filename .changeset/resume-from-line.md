---
'@toolbox/cnc-core': minor
'@toolbox/cnc': minor
'@toolbox/desktop': minor
---

Resume a program part way: in the Programme panel, "Reprendre à partir d’ici…" lets you drag the 3D timeline to the restart point (tool change and M0 marks, elapsed / remaining time, arrow keys step one move), shows the tool to mount, the warnings and the preamble, then starts the job from there. `resumeFrom` (cnc-core) rebuilds the modal state (units, plane, WCS, feed, spindle, coolant, tool, position) and writes a safe approach: lift with G53, rapid to X Y, spindle on and dwell, slow plunge, restore the feed. `job.start` and `JobInfo` gain optional `startLine` and `preamble` (TS and Rust hubs), so progress and the live 3D view stay right on every client.

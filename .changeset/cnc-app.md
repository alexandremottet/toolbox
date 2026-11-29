---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
'@toolbox/desktop': minor
---

Add CNC: G-code templates built from blocks, a bed hole grid with fixtures, and GRBL 1.1 control over USB from the desktop or a phone.

- `@toolbox/cnc-core`: types and hub protocol, block-to-G-code compiler (drilling expanded by hand, GRBL has no canned cycles), template params and formulas, grid and fixture math, GRBL status parser and job streamer.
- `@toolbox/cnc`: projects, global library, React Flow editor with preview and `.nc` export, machine panel, phone pendant view, Web Serial in Chrome/Edge, keyboard and USB keypad shortcuts with confirmation overlays, and a keyboard personalisation page with printable key stickers.
- `@toolbox/desktop`: the shell hosts the CNC hub: it owns the serial port and `cnc.json`, streams jobs so they survive a phone dropping off, and runs the LAN server for the phone.

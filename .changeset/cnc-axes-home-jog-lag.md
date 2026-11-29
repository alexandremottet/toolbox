---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
'@toolbox/desktop': patch
---

Axis direction settings, since-home positions and a Windows jog lag fix.

- Réglages: new "Sens des axes (GRBL)" panel. It reads the machine settings (`$$`) and inverts an axis with one checkbox, flipping `$3` and `$23` together so homing still seeks the same switch.
- Position panel: a button switches the big readout between work position and position since the last homing cycle.
- Windows desktop: jog and position updates no longer stall up to 1 s. Reads and writes on the cloned COM handle are serialised by Windows and share its timeouts, so the read timeout is now 20 ms and the 1 s write timeout is no longer set there.

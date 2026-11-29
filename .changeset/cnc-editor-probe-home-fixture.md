---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

New editor blocks for homing and fixtures, and a Z probe block that asks for confirmation.

- Palpage Z: stops the spindle, pauses so the plate can be laid under the tool, probes and sets Z0 (plate bottom), then pauses again so it can be removed. Each pause is confirmed from the keyboard.
- Program pauses (`M0` from Palpage Z or Pause) show a full-screen overlay with the block's message; Entrée or the Pause / reprise key resumes, the Arrêt key stops. Pause messages are now sent as `(MSG, …)` so GRBL echoes them.
- New "Home machine" block: `$H` inside a program, the G54 work origin is kept. A homing cycle run from a program now also updates the recorded machine home.
- New "Équerre / gabarit" block: rapids to the fixture's reference corner (its dx, dy from the current X0 Y0) and makes it X0 Y0. "Utiliser le 0 du gabarit" goes to the fixture's own zero instead, when it has one (warning and reference corner otherwise). N° 0 makes the current position X0 Y0 without moving.
- Réglages → Équerres: a fixture can have its own zero ("0 propre"), as an X / Y offset from its reference corner.
- Every number field (settings, block fields, template parameters) has ▲ / ▼ buttons that repeat when held; the arrow keys step it too, Shift ×10. A formula field is left alone.
- Machine → Position: click a work coordinate to type it; the current position takes that value (`G10 L20 P1`).
- Machine → "Aller à": type X / Y / Z work coordinates (an empty axis does not move) and rapid there after a confirmation; X/Y moves lift Z near the machine top first.

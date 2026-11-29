---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

Jog off a limit switch, and a bed grid that follows the machine home on its own.

- Machine: jog now works in alarm. On a pressed limit switch only the move away from it is allowed (the other buttons are greyed out with the reason). The side comes from the last jog on that axis, else the homing direction (`$23`). The jog soft-resets GRBL after `ALARM:1`/`ALARM:2`, turns hard and soft limits off (`$21=0`, `$20=0`) while the switch is pressed, unlocks (`$X`), then jogs. Limits come back on once the machine is Idle with no switch pressed, or by hand with "Réactiver maintenant".
- Grid: the app keeps the machine home itself. On connect it reads `$$` and computes the homing position (`$23`, `$27`, `$130`, `$131`); each real `$H` replaces it with the measured position, kept in the data. With "Grille depuis le home machine" (on by default), holes are measured from that home, whatever the G54 work origin is. Off, the origin is the raw MPos, as before.
- The home corner, and so the direction holes are counted in, follows `$23`. Réglages → grille shows it on a square of the bed; clicking a corner forces it.
- Machine → "Le trou 1·1 est ici" records the first hole from the current spindle position, instead of typing its distance.
- Existing data keeps its hole positions: the old raw-MPos origin is converted to a distance from home once the home is known.

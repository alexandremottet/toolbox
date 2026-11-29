---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

Jog off a limit switch, a grid measured from the machine home, and a home-corner picker.

- Machine: jog now works in alarm. On a pressed limit switch only the move away from it is allowed (the other buttons are greyed out with the reason). The side comes from the last jog on that axis, else the homing direction (`$23`). The jog soft-resets GRBL after `ALARM:1`/`ALARM:2`, turns hard and soft limits off (`$21=0`, `$20=0`) while the switch is pressed, unlocks (`$X`), then jogs. Limits come back on once the machine is Idle with no switch pressed, or by hand with "Réactiver maintenant".
- Grid: new "Grille depuis le home machine" toggle, on by default. The position where `$H` ends is recorded and kept in the data, and hole positions are distances from it, whatever the G54 work origin is. Off, the origin is the raw MPos, as before. While no home is recorded, the grid origin buttons, the keyboard wizard and the "Origine grille" block refuse to run.
- Réglages → grille: the Sens X / Sens Y selects are replaced by a square where you click the corner the machine homes to. Holes are counted from that corner, which sets the axis signs.
- Existing data: the grid now defaults to the home reference. Run a `$H`, click your home corner and enter the distance from home to the first hole.

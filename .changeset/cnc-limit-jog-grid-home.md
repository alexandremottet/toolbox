---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

Clear a limit alarm and jog off the switch, and a bed grid that follows the machine home on its own.

- Machine: "Déverrouiller ($X)" becomes "Effacer l’alarme" and works after a limit alarm, as in OpenBuilds: it soft-resets GRBL when in alarm, waits for it to boot, then sends `$X`. Jog then works in any direction to get off the switch; if the alarm comes back as the switch releases, clear it again. A jog pressed during an alarm clears it first. The panel shows which limit switches are pressed.
- Grid: the app keeps the machine home itself. On connect it reads `$$` and computes the homing position (`$23`, `$27`, `$130`, `$131`); each real `$H` replaces it with the measured position, kept in the data. With "Grille depuis le home machine" (on by default), holes are measured from that home, whatever the G54 work origin is. Off, the origin is the raw MPos, as before.
- The home corner, and so the direction holes are counted in, follows `$23`. Réglages → grille shows it on a square of the bed; clicking a corner forces it.
- Machine → "Le trou 1·1 est ici" records the first hole from the current spindle position, instead of typing its distance.
- Existing data keeps its hole positions: the old raw-MPos origin is converted to a distance from home once the home is known.

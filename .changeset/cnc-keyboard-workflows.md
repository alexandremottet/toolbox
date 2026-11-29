---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

Keyboard workflows for the bed grid, templates and step-by-step runs.

- "Origine depuis la grille" shortcut (default G): type hole X, hole Y, pick the fixture with the arrows, then G54 XY is set there and the machine moves to it.
- "Choisir un modèle" shortcut (default T): list of every template, arrows, Enter, then param entry and launch.
- "Projet pas à pas" shortcut (default P): pick a project and a template, then each block runs as its own job, shown full screen with its G-code; Enter starts the next block, Échap stops or leaves with the spindle off.
- New "Origine grille" block: sets G54 XY on a bed hole plus a fixture (by number) inside a program, formulas allowed.
- Personnalisation: drag a key onto another to swap their actions, colours and texts (or use "Déplacer vers une autre touche…"), and edit an existing action from the key panel or the shortcut table.

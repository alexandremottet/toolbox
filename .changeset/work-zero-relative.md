---
'@toolbox/cnc-core': patch
'@toolbox/cnc': patch
---

"Aller au 0 0 du travail" works from the origin set by hand on the jig corner hole again: it rapids to the stock corner in work coordinates and zeroes X Y there, instead of recomputing G54 from the grid. Pressed twice with the origin untouched, it only goes back to X0 Y0. Pointings imported without a work zero offset use the stock corner nearest the hole.

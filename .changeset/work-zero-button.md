---
'@toolbox/cnc-core': minor
'@toolbox/cnc': minor
'@toolbox/cnc-prep': minor
---

"Aller au 0 0 du travail": a Prépa job now carries its work zero (the stock corner its jig locates, as an offset from the jig corner hole, `workZero` in the pointing meta). In the CNC app, the Programme panel shows the job with one button that sets G54 XY on that hole plus the offset and rapids to X0 Y0, nothing to type; it replaces "Aller au coin du brut" and is also a key action (`workZero`). Fusion .nc files can be attached to the job (`jobFiles`, by file name) and are run from there. Prépa: the "Travail" step exports the job even without screws (jig + clamps), pointing points and the layout DXF are now relative to that work zero, and the Fusion setup origin goes on that stock corner.

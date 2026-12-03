---
'@toolbox/cnc-stock': minor
'@toolbox/cnc-prep': minor
---

Prépa CNC: import a part as STEP (flat plate: outline, thickness and through holes read from the mesh, occt-import-js loaded on demand). The jig gains a support plate under the stock with relief cut-outs around every through hole where the cutter goes, M6 screws on grid holes clear of the reliefs, and L pieces raised to support + stock height. "DXF du patron" exports every jig piece (outline, holes, cut-outs, counterbores) for CAD or cutting. cnc-stock: `plateFromMesh`, `supportPiece`, `gaugeDxf`, contour offset helpers, and `Profile.cutouts` in `extrude`.

# @toolbox/cnc-prep

## 0.5.2

### Patch Changes

- Updated dependencies [521a3ae]
  - @toolbox/cnc-core@0.13.0
  - @toolbox/cnc-editor@0.9.1
  - @toolbox/cnc-stock@0.5.2

## 0.5.1

### Patch Changes

- Updated dependencies [5d66261]
- Updated dependencies [e51522a]
- Updated dependencies [5442d4d]
  - @toolbox/cnc-core@0.12.0
  - @toolbox/cnc-editor@0.9.0
  - @toolbox/cnc-stock@0.5.1

## 0.5.0

### Minor Changes

- fe03caf: Prépa CNC: "Tourner le brut de 90°" turns the stock with its parts and screws, and the pointing program can send the bit to a chosen position after the last hole, before the pause for screwing.

### Patch Changes

- Updated dependencies [1bf47fe]
- Updated dependencies [1bf47fe]
- Updated dependencies [1bf47fe]
- Updated dependencies [fe03caf]
- Updated dependencies [9542eab]
  - @toolbox/cnc-core@0.11.0
  - @toolbox/cnc-stock@0.5.0
  - @toolbox/cnc-editor@0.8.5

## 0.4.1

### Patch Changes

- Updated dependencies [11b40e5]
  - @toolbox/cnc-core@0.10.1
  - @toolbox/cnc-editor@0.8.4
  - @toolbox/cnc-stock@0.4.1

## 0.4.0

### Minor Changes

- a03e001: Prépa CNC: reuse a jig already printed ("Patron existant"), taken from another project or entered by hand (corner hole → stock corner offset, arm lengths). In grid mode the stock is only placed where its reference corner fits that jig; the jig panel warns when the stock is off it, shorter than an arm or on another pitch. cnc-stock: `StockOptions.anchor` for `minimumStock`, `fillStock` and the variants, `gaugeFit`, and `GaugeOptions.fit` in `gridGauge`.
- 25446ce: Prépa CNC: import a part as STEP (flat plate: outline, thickness and through holes read from the mesh, occt-import-js loaded on demand). The jig gains a support plate under the stock with relief cut-outs around every through hole where the cutter goes, M6 screws on grid holes clear of the reliefs, and L pieces raised to support + stock height. "DXF du patron" exports every jig piece (outline, holes, cut-outs, counterbores) for CAD or cutting. cnc-stock: `plateFromMesh`, `supportPiece`, `gaugeDxf`, contour offset helpers, and `Profile.cutouts` in `extrude`.
- 0acc53d: "Aller au 0 0 du travail": a Prépa job now carries its work zero (the stock corner its jig locates, as an offset from the jig corner hole, `workZero` in the pointing meta). In the CNC app, the Programme panel shows the job with one button that sets G54 XY on that hole plus the offset and rapids to X0 Y0, nothing to type; it replaces "Aller au coin du brut" and is also a key action (`workZero`). Fusion .nc files can be attached to the job (`jobFiles`, by file name) and are run from there. Prépa: the "Travail" step exports the job even without screws (jig + clamps), pointing points and the layout DXF are now relative to that work zero, and the Fusion setup origin goes on that stock corner.

### Patch Changes

- Updated dependencies [d64cd3b]
- Updated dependencies [a03e001]
- Updated dependencies [25446ce]
- Updated dependencies [ecb8ca0]
- Updated dependencies [9eafcd8]
- Updated dependencies [0acc53d]
  - @toolbox/cnc-core@0.10.0
  - @toolbox/cnc-stock@0.4.0
  - @toolbox/cnc-editor@0.8.3

## 0.3.1

### Patch Changes

- Updated dependencies [f00291b]
  - @toolbox/cnc-core@0.9.1
  - @toolbox/platform@0.2.1
  - @toolbox/cnc-editor@0.8.2
  - @toolbox/cnc-stock@0.3.1

## 0.3.0

### Minor Changes

- 0773cef: Prépa CNC: the pointing program spots the screw holes for drilling by hand. Its depth is measured from the stock top (2 mm by default, at most thickness + 1 mm), and the program's launch parameter is now `depth` instead of `thickness`.
- 78ec9dd: Prépa CNC: the pointing program no longer sets the work origin. Its points are relative to the grid hole at the jig corner (crossing of the jig screw column and row, the red ring on the plan), where the user jogs and sets the work origin by hand; the panel lists the screws as hole offsets from it and gives the stock corner in work coordinates (to check it with "Aller à" in the CNC app). The layout DXF uses the same origin. `pointingTemplate` takes `origin: 'current'` to leave out the gridOrigin block and the holeX / holeY params.

### Patch Changes

- Updated dependencies [607de69]
- Updated dependencies [0773cef]
- Updated dependencies [78ec9dd]
  - @toolbox/cnc-core@0.9.0
  - @toolbox/cnc-stock@0.3.0
  - @toolbox/cnc-editor@0.8.1

## 0.2.0

### Minor Changes

- 622193a: Add Prépa CNC: stock, locating jig (3MF) and pointing program prep, sharing programs with the CNC app.
- e908df8: Prépa CNC: export the layout as DXF (stock, screws, parts, one placing mark per part) for CAD/CAM; DXF parts keep their file origin.

### Patch Changes

- Updated dependencies
- Updated dependencies [622193a]
- Updated dependencies [e908df8]
  - @toolbox/cnc-core@0.8.0
  - @toolbox/cnc-stock@0.2.0
  - @toolbox/cnc-editor@0.8.0

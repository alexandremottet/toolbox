# @toolbox/cnc-prep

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

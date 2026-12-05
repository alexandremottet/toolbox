# `@toolbox/cnc-stock`: features

Pure geometry and search behind Prépa CNC. No DOM. Modules in `src/<name>/`, tests in `test/`.

- **dxf**: parse DXF contours (LINE, ARC, bulges, ELLIPSE, SPLINE; inch and cm), write R12 DXF. `test/dxf.test.ts`, `test/dxfWrite.test.ts`
- **step**, **mesh**: plate outline and through holes from a STEP mesh; watertight meshes and 3MF. `test/step.test.ts`, `test/gauge.test.ts`
- **layout**: arrangers (shelf, contour, blocks), rectangle collisions (stop at contact, slide, free spot). `test/layout.test.ts`, `test/blocks.test.ts`, `test/collide.test.ts`
- **stock**: minimum stock, auto layout, fill a stock, fill variants A / B / C, upper bound, screws and their validation, screw footprint, tool border. `test/stock.test.ts`, `test/fill.test.ts`, `test/tool.test.ts`
- **gauge**: grid jig (L, two stops), support plate, fit of an existing jig, jig DXF. `test/gauge.test.ts`, `test/support.test.ts`, `test/existingGauge.test.ts`
- **program**: pointing template for the screw holes, with an optional move to an end position before the pause. `test/program.test.ts`
- **compare**: two jobs, shared drilling. `test/compare.test.ts`

Search tests run real searches: keep their inputs small.

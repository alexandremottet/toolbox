---
'@toolbox/cnc-prep': minor
'@toolbox/cnc-stock': minor
---

Prépa CNC: the pointing program no longer sets the work origin. Its points are relative to the grid hole at the jig corner (crossing of the jig screw column and row, the red ring on the plan), where the user jogs and sets the work origin by hand; the panel lists the screws as hole offsets from it and gives the stock corner in work coordinates (to check it with "Aller à" in the CNC app). The layout DXF uses the same origin. `pointingTemplate` takes `origin: 'current'` to leave out the gridOrigin block and the holeX / holeY params.

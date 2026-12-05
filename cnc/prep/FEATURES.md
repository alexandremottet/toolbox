# Prépa CNC (`@toolbox/cnc-prep`): features

Prepare a job before going to the machine: which stock, where the parts go on it, where it sits on the bed, how it is located and screwed down, and the program that spots the screw holes. Labels in quotes are the French labels of the UI.

A project is worked through six steps; the plan on the right shows stock, parts, screws, jig and bed grid at every step.

## Projets

- Create, rename, delete a prépa ("4 lapins"…).
- Export / import one project as a file; save and restore everything ("Sauvegarde", asks before replacing).
- "Comparer": pick two grid projects and see whether they can share the same stock position and the same drilling.

## 1 Pièces

- Add a rectangular part (length, width), or import a DXF outline (units detected, ignored entities listed), or import a STEP plate (outline, thickness and through holes read from the 3D model).
- Quantity per part.
- "Ø outil (bordure)": the cutter diameter; a band of that width is kept free around every part.

## 2 Agencement

- **Automatic**: the app arranges the parts and finds the smallest stock that takes them with their screws.
- **Fill a given stock**: enter the stock size; the app places as many parts as possible, shows the theoretical maximum and several propositions (more parts, fewer screws, no screw at all) to choose from.
- **Quantity as a target**: what does not fit is parked outside the stock and listed.
- **Manual ("Libre")**: place the parts by hand; add, duplicate, rotate by 90°, delete, drag. Rectangles stop at contact and a copy lands on the first free spot; DXF parts can overlap, with a warning.
- Gap between parts; warnings live on the plan.

## 3 Brut

- Stock size, thickness, margins at the edge and for clamps; maximum stock the machine takes.
- With the bed grid ("Vis sur la grille"): the stock is positioned so that screws fall on bed holes; minimum number of screws in total and per quarter; screw head diameter, margin, footprint.
- Without grid: stock corner on a reference point, clamps only.
- "Tourner le brut de 90°": stock, parts and screws turn together, counter-clockwise; the front-left corner stays in place (to the nearest bed hole with the grid, so every screw keeps its place on the parts).
- Drag the stock on the plan (magnet snap); click a hole to remove or put back a screw; every broken rule is listed as a violation.

## 4 Patron

- A locating jig to 3D print, screwed on the bed grid, that puts the stock corner at a known place: L shape or two stops, chosen corner, thickness, hole and counterbore sizes, corner relief.
- Optional support plate under the stock, with cut-outs where the cutter goes through.
- Downloads: 3MF for printing, DXF of every jig piece.
- "Patron existant": reuse a jig already printed, taken from another project or entered by hand; the stock is then only placed where it fits that jig, with warnings when it does not.

## 5 Travail

- Summary of the job: stock, placed and parked parts, screws kept, violations.
- The work zero is the stock corner the jig locates ("0 0 du travail").
- "DXF de l'agencement" for CAD / CAM: stock, parts, screws, and one mark per part showing where its own origin lands and its rotation.

## 6 Programmes

- Pointing program ("Pointage des vis"): spots every screw hole so it can be drilled by hand; drill diameter and depth from the stock top.
- "Fin du pointage, X / Y" (step 5): where the bit goes after the last hole, spindle stopped, before the pause for screwing; from the work zero, empty = it stays above the last hole. Changing it marks the generated program as out of date.
- "Export vers l'appli CNC": one file that carries the program, the work zero and the job data; the CNC app lists it under Pointages. A job without screws still exports its work zero.
- Also `.nc` export, and other programs of the project edited with the same block editor as the CNC app.

## Where the code is

`src/features/<step>/` (`parts`, `layout`, `stock`, `gauge`, `pointing`, `programs`, `compare`, `projects`), plan in `src/shared/canvas/`, one test file per topic in `test/`. Geometry and search: [`@toolbox/cnc-stock`](../stock/FEATURES.md).

---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

CNC: import and run G-code files (.nc) from a CAM post-processor for GRBL (Fusion's "Grbl" post). The new "Fichiers .nc" tab imports several files at once (same name replaces), keeps them on the device (IndexedDB), and lists tools, line count, estimated time, cut zone and the checks: G10, G92 and G55–G59 (they would override the work origin set by hand), G28/G30, G53, inches, codes GRBL refuses (M6, canned cycles…), tool changes without M0, plunge without spindle, and Fusion setup sheets without code (their tool diameters fill in the operation files). A 3D view (three.js, loaded on demand) shows rapids and cuts with a simulation slider, and in the Programme panel follows the running job: machined part in the accent colour, tool at the machine position. `analyzeGcode` in cnc-core parses the GRBL dialect (arcs in G17/G18/G19, helical, R or IJK, G20/G91).

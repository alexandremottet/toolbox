---
'@toolbox/cnc': minor
'@toolbox/cnc-core': minor
---

Number field arrows, typed coordinates and "Aller à".

- Every number field (settings, block fields, template parameters) has ▲ / ▼ buttons that repeat when held; the arrow keys step it too, Shift ×10. A formula field is left alone.
- Machine → Position: click a work coordinate to type it; the current position takes that value (`G10 L20 P1`).
- Machine → "Aller à": type X / Y / Z work coordinates (an empty axis does not move) and rapid there after a confirmation; X/Y moves lift Z near the machine top first.

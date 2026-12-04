---
'@toolbox/cnc': patch
'@toolbox/cnc-core': patch
'@toolbox/b-analysis': patch
'@toolbox/b-analysis-ui': patch
---

No change in behaviour. The CNC machine panel, the keyboard shortcuts and the core data and types modules are split into smaller files, and B-Analysis is built with Vite 8. Tests no longer depend on the speed of the machine, and CI runs them on every push.

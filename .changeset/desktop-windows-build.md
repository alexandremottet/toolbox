---
'@toolbox/desktop': patch
---

Fix the Windows desktop build (Tauri config passed as a file, pnpm spawned through a shell), and turn off Tauri's native file drop so HTML drag and drop works in the apps on Windows.

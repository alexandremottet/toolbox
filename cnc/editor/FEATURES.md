# `@toolbox/cnc-editor`: features

Block editor shared by the CNC app and Prépa CNC.

- `TemplateEditor` (`src/editor/`): palette of blocks, sequence, fields per block, params; `onChange(graph, params)` debounced, flushed when the editor closes. `test/editor.test.tsx`
- Number inputs and shared UI (`src/ui/`).
- `styles.css`: CNC tokens and classes, imported by every CNC app. No glass, gradient, pill or large radius (`test/style-guard.test.ts`).

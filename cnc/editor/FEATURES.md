# `@toolbox/cnc-editor`: features

Block editor shared by the CNC app and Prépa CNC.

- `TemplateEditor` (`src/editor/`): palette of blocks, sequence, fields per block, params; `onChange(graph, params)` debounced, flushed when the editor closes. The Fichier .nc block picks among `fileNames` and is offered only when they are given (not in Prépa); the listing folds a block past 200 lines. `test/editor.test.tsx`
- Number inputs and shared UI (`src/ui/`).
- `styles.css`: CNC tokens and classes, imported by every CNC app. No glass, gradient, pill or large radius (`test/style-guard.test.ts`).

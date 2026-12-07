# CNC: features

Two apps for a hobby GRBL router with a bed of threaded holes.

**CNC app**, at the machine: [web/FEATURES.md](web/FEATURES.md)
- Build drilling and spotting programs from blocks, with parameters, without writing G-code.
- Drive the machine: connect, jog, home, probe Z, set the work origin from the bed grid and fixtures.
- Run programs, pause, resume, restart part way; follow the job in 3D.
- Import and check G-code from CAM (Fusion 360) before running it; chain several files into one program.
- Do all of it from a keyboard or USB keypad, with printable key stickers.
- Use a phone as a pendant.
- Follow a running job from another computer, read-only, with a stop button.

**Prépa CNC**, at the desk: [prep/FEATURES.md](prep/FEATURES.md)
- Arrange parts on a stock, or find the smallest stock.
- Place the stock on the bed grid and choose the screws.
- Print a locating jig, or reuse one.
- Produce the pointing program and the layout DXF for CAM.

**From one to the other**: Prépa exports a program file; the CNC app imports it under Pointages, puts X0 Y0 on the stock corner in one click, runs the pointing, then the CAM files of the job.

Libraries: [core](core/FEATURES.md) (compiler, GRBL, grid, data), [stock](stock/FEATURES.md) (geometry and search), [editor](editor/FEATURES.md) (block editor). Desktop hub: [../desktop/shell/FEATURES.md](../desktop/shell/FEATURES.md).

# `@toolbox/cnc-core`: features

Pure TypeScript, no DOM. Everything the CNC apps compute. One test file per module in `test/`.

- **Compiler** (`src/compile.ts`, `src/nodes.ts`): block graph to GRBL G-code; pecks expanded by hand; errors and warnings; line-to-block attribution; `compileSteps` for step-by-step runs. `test/compile.test.ts`
- **Grouped programs** (`ncFile` block, `groupTemplate`, `includeLines`, `includedFiles`): a program runs imported .nc files given to `compile` by name; the program end of each file is dropped; `programSections` / `sectionAt` locate each file in the streamed lines. `test/include.test.ts`
- **Params and formulas** (`src/formula.ts`): sandboxed expressions, French errors. `test/formula.test.ts`
- **Data** (`src/data`, `src/types`): defaults, normalizer for stored data, migrations of old saves. `test/data.test.ts`
- **Project and program files**: `.cncproj.json`, `.cncprog.json`; pointing import with keep / replace / both. `test/pointing.test.ts`
- **GRBL protocol** (`src/grbl.ts`): status and `$$` parsing, jog and probe commands, homing speed commands and checks ($24 / $25), errors, alarms, limit pins. `test/grbl.test.ts`
- **Grid** (`src/grid.ts`): holes measured from the machine home, home corner, origin commands, job work zero, machine coordinates shown from the home (display only). `test/grid.test.ts`
- **Streamer** (`src/streamer.ts`): `GrblHub`, used in the tab for Web Serial and the simulator (the desktop has its own in Rust). Stamps `JobInfo.startedAt` / `endedAt` (epoch ms, injectable clock) when a job starts and when it ends (done, stopped, error). `test/streamer.test.ts`
- **Simulator** (`src/sim.ts`): `GrblSim`, GRBL 1.1 byte for byte. `test/sim.test.ts`
- **G-code analysis** (`src/gcode.ts`): toolpath, tools, bounds, issues of an imported .nc file. `test/gcode.test.ts`
- **Resume** (`src/resume.ts`): modal state at a line, preamble, timeline. `test/resume.test.ts`
- **Remaining time** (`src/remaining.ts`): time left of a running job from the profile of its last run (`RunProfile`, recorded by the desktop hub), else from the toolpath estimate scaled by the pace seen so far. `test/remaining.test.ts`
- **Keyboard model** (`src/keys.ts`, `src/actions.ts`, `src/choices.ts`, `src/templates.ts`): action registry shared by buttons and shortcuts, default keymap, conflicts, key colours; the lists opened by a key (`pickTemplate`, `pickProgram`, and `pickAny`: every template then every imported program, each row saying "Modèle" or "Programme"). `test/keys.test.ts`
- **Machine options** (`src/options.ts`): control, then project, then global. `test/options.test.ts`

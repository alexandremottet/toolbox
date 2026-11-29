# T00: Repo scaffold

## Goal
An empty but working monorepo that every other task builds into.

## Create
```
package.json            private, "packageManager": "pnpm@9", scripts: build, test, lint, dev, typecheck
pnpm-workspace.yaml     apps/*, packages/*
turbo.json              build (dependsOn ^build, outputs dist/**), test, lint, typecheck, dev (persistent, no cache)
tsconfig.base.json      strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, module/moduleResolution "Bundler", target ES2022, declaration
biome.json              2-space, single quotes, no semicolons, line width 100
.gitignore              node_modules, dist, .turbo, data/cache, .env, src-tauri/target
.env.example            FMP_API_KEY=, DATA_PATH=./data, BANA_LLM=claude-cli
.nvmrc                  22
data/dictionary/index.json   {"version":1,"stocks":[],"groups":[]}
data/cache/.gitkeep
packages/<name>/        empty package template (see below) for: core fmp store quant ui collector analyzer
apps/<name>/            empty folders for: web cli desktop (each task creates its own package.json)
```

Package template (`packages/x`):
```
package.json   name @bana/x, type module, exports {".": {"types": "./dist/index.d.ts", "import": "./dist/index.js"}}, scripts build (tsup src/index.ts --format esm --dts), test (vitest run), lint (biome check src), typecheck (tsc --noEmit)
tsconfig.json  extends ../../tsconfig.base.json, include src
src/index.ts   export {}
```

Dev dependencies at the root: `typescript`, `turbo`, `@biomejs/biome`, `vitest`, `tsup`.

Also: `git init`, plus a first commit "chore: scaffold monorepo". Local git only for now, no remote. If a remote is added later, it must be private (FMP terms).

## Done when
- `pnpm install && pnpm build && pnpm test && pnpm lint` succeeds on the empty packages.
- `README.md` has 10 lines max: what the repo is, `pnpm i`, `pnpm dev`, and a link to PLAN.md and tasks/.

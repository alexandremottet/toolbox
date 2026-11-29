# B-Analysis

Stock event dictionary (why AAPL, NVDA, ASML moved) and a viewer comparing what articles expected with what really happened.

From the Toolbox root:

    pnpm install
    cp b-analysis/.env.example b-analysis/.env   # add FMP_API_KEY
    pnpm bana update --all                        # fills b-analysis/data/dictionary
    pnpm dev:b-analysis                           # website, http://localhost:5182

The CLI reads `.env` and resolves `DATA_PATH` from this folder (the one holding `.env.example`). In the desktop shell the dictionary is read from disk; its folder can be changed in the app settings (default `b-analysis/data/dictionary`, or `DICTIONARY_PATH`).

## Layout

```
web/        @toolbox/b-analysis             the viewer (React 18, Tailwind 3, own theme)
cli/        @toolbox/b-analysis-cli         `bana`: builds and updates the dictionary
core/       @toolbox/b-analysis-core        domain schemas, config, glossary, i18n
fmp/        @toolbox/b-analysis-fmp         Financial Modeling Prep client with cache
store/      @toolbox/b-analysis-store       dictionary reader/writer (fs and http)
quant/      @toolbox/b-analysis-quant       returns, moves, scoring
methods/    @toolbox/b-analysis-methods     prediction methods compared with the articles
collector/  @toolbox/b-analysis-collector   news and article sources
analyzer/   @toolbox/b-analysis-analyzer    LLM reasoning
ui/         @toolbox/b-analysis-ui          components (`pnpm --filter @toolbox/b-analysis-ui preview`)
data/       dictionary (versioned) and cache (ignored)
```

Code style is Biome (`pnpm lint:b-analysis`), not Prettier.

Design: [PLAN.md](PLAN.md), [METHODS.md](METHODS.md). Original work packages: [tasks/](tasks/README.md) (paths there predate the move: `apps/web` is `web/`, `packages/x` is `x/`).

# Contributing

Thanks for taking a look at BidCeiling. The project is small, opinionated, and built around one rule: **every number on a sheet must be traceable to a row or a committed assumption, never to the model.**

## Development setup

```bash
git clone https://github.com/NSEVEjk0/bidceiling.git
cd bidceiling
npm install
cp .env.example .env.local
npm run dev
```

No keys are required for the preview workspace. Without a model key, the desk uses the standard deterministic layout; without a Monid key, it uses the bundled preview dataset. Both paths are first-class and must stay working.

## Before opening a pull request

```bash
npm run typecheck
npm test
npm run build
```

If you touched the OpenUI library, regenerate the spec:

```bash
npm run generate:spec
```

If you touched the interface program, run the audit tests and at least one real generation with a model key. Verify that the program still contains zero data literals and that the standard fallback remains valid.

## Code map

- `src/lib/bid-math.ts`, `fees.ts`, `comp-selection.ts` — pure math and evidence logic. Shared by browser and server; keep them free of I/O and framework imports.
- `src/lib/monid.ts` — provider adapter. Keep normalizers tolerant of string-typed numbers and common field aliases; never fall back to preview rows in a live run.
- `src/lib/openui-library.tsx` — generated interface components. Components must render safely when optional object props are null/partial during streaming. Keep prop schemas flat and positional order intentional.
- `src/lib/openui-prompt.ts`, `program-format.ts`, `audit.ts` — prompt, canonical program and audit. If you change the program structure or variable names, update all three and the docs.
- `src/app/api/lock/route.ts` — server parity. Do not trust client-computed ceilings; verify the seal and recompute.
- `src/app/desk/` — workspace. Runs and policy live in `localStorage`; no account system.

## Design and copy

- The product is a professional tool for auction buyers. Use precise domain language; avoid hype.
- A lot with insufficient evidence must **hold**, never show a guessed point ceiling.
- Never describe an ended bid as a settled sale unless a confirmed sales-history feed proves it.
- No model-written prices, fees or ceilings. Every interaction that changes the number must be explainable on screen.
- Keep the preview dataset clearly labelled wherever it appears.

## Commit style

Clear, imperative subject lines (e.g. `Fix evidence gate for thin asks`), scoped commits, and tests with behaviour changes. Do not include generated or secret files in commits.

## Reporting security issues

See [SECURITY.md](SECURITY.md). Do not open public issues for vulnerabilities.

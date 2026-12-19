# Architecture

BidCeiling is a single Next.js 16 application with client-side state, server routes, and no database. The same TypeScript math module runs in the browser and on the server, which makes parity a real check on the pipeline rather than a comparison of two implementations.

## Components

| Layer | Path | Responsibility |
| --- | --- | --- |
| Marketing & docs | `src/app/page.tsx`, `docs/`, `security/`, `about/`, `terms/`, `privacy/`, `status/` | Product site, method documentation, legal and status pages |
| Workspace | `src/app/desk/` | Composer, run view, saved runs, program/provenance/policy drawers |
| OpenUI library | `src/lib/openui-library.tsx` | Six custom components + four pure functions; renders the generated program |
| Math & evidence | `bid-math.ts`, `fees.ts`, `comp-selection.ts` | Anchors, evidence gates, fee tiers, ceiling solver, verdicts, totals, comp filters |
| Data gateway | `monid.ts`, `preview-data.ts` | Monid client (envelopes, cache, normalizers) and bundled preview fixtures |
| Sealing & parity | `signing.ts`, `api/lock/route.ts` | HMAC snapshot sealing and independent lock recomputation |
| Interface compiler | `openui-prompt.ts`, `program-format.ts`, `generate.ts`, `audit.ts` | Prompt + tools + example, model streaming, schema/literal audit |
| Client store | `client-store.ts` | Policy and saved runs in `localStorage` |
| Rate limits | `rate-limit.ts` | Per-client sliding windows and a daily live-run budget |

## Run lifecycle

```
Browser                          Next.js server                     Providers
───────                          ──────────────                     ─────────
Build bid sheet
  ├─ POST /api/runs ───────────▶ parse brief
  │                              merge policy overrides
  │                              fetch evidence ──────────────────▶ Monid → Bid.Cars / Carfax
  │                              select in-band comps
  │                              sign each LotView (HMAC)
  │◀──────────────────────────── { run, meta }
  │
  ├─ POST /api/generate ───────▶ build prompt (tools + example)
  │◀──── stream OpenUI Lang ──── stream model deltas ────────────▶ OpenRouter / provider
  │
  │  Renderer parses stream; when stream closes:
  │  run_list Query resolves from runStore (prefetched rows)
  │  @Evaluate / @RunTotals compute in the browser
  │
  ├─ POST /api/audit ──────────▶ createParser(schema) + literal scan
  │◀──────────────────────────── AuditResult
  │
  │  User opens a lot, excludes a comp (rev bump → run_list re-runs),
  │  explores What-if, resets or arms an override.
  │
  └─ POST /api/lock ───────────▶ verify snapshot seal
                                 recompute medians, anchors, fees, ceiling
                                 compare with client ceiling (≤ 1¢)
                                 require override reason if policy differs
                                 return LockedCard
```

The browser starts `/api/runs` and `/api/generate` in parallel. The model does not need live rows: it writes a Query and functions that read them. OpenUI Queries do not execute while `isStreaming` is true (verified in `@openuidev/react-lang@1.3.1`), so prefetching in parallel hides most of the data wait behind the model stream.

## Data contracts

### `LotView`

A `LotView` is a lot fact record plus its `evidence` bundle and committed policy fields:

- identity and auction facts: `lotId`, `vehicle`, `year`, `make`, `model`, `trim`, `vin`, `damage`, `secondaryDamage`, `titleBrand`, `titleClass`, `runDrive`, `odometer`, `location`, `state`, `currentBidCents`, `bidSeenAt`, `estRetailCents`, `truckingCents`, `auction`, `url`, `dataStatus`
- `evidence`: `asks[]`, `ended[]` (each with `included`, `reason`, `intrinsicIncluded`, raw price/mileage/date/url/provenance) and recomputed counts/medians
- policy snapshot: `policyEdgeCents`, `policyTitleFeeCents`, `policyCashCapCents`, `policyVersion`, `policyMinEndedBids`, `policyMinAsks`
- mutable per-session fields: `bidSeenOverrideCents`, `snapshotSig`

All money is integer cents. Percentages are numbers (e.g. `28` means 28%).

### Sealing

`signLotView` computes HMAC-SHA256 over canonical JSON of:

- the lot fact fields (excluding `snapshotSig` and `bidSeenOverrideCents`), and
- the raw ask/ended rows (excluding `included` and `reason`).

This lets a user change inclusion, bid seen and assumptions without invalidating the seal, while any change to a raw price, row set or lot fact fails verification in `/api/lock`.

### Evidence selection

Ask filters: exact year, normalized trim, odometer ±15%, distance ≤75 mi when present, price >0. With five or more in-band asks, rows more than 40% from the in-band median are marked outliers. Every failing row is retained with a reason.

Ended-bid filters: final bid present (>0), same year, trim equal when present, odometer ±25%, damage class equal when both known, Sun Belt state when present, subject lot excluded, dedupe by row id. Similar-lot and optional sales-history rows are merged and labelled by `matchBasis`.

The evidence gate requires `askIncludedCount ≥ policyMinAsks` (5) and `endedIncludedCount ≥ policyMinEndedBids` (3).

### Fee schedule

`feesAt(bidCents, titleFeeCents)` returns a total and five lines: buyer fee (published tiers, 7.5% secured above $15,000), virtual bid (live, non-clean tiers), gate $95, environmental $15, title fulfillment (policy, default $20). Fees are monotone non-decreasing in the bid, so `solveCeiling` binary-searches the $25 grid for the largest feasible step.

### Bid numbers

`evaluateLot(view, options)` returns:

- `askExitCents`, `clearingExitCents`, `exitUsedCents`, `anchorUsed`
- `ceilingCents` (nullable), `feesAtCeilingCents`, `feeLines`, `targetMarginCents`, `actualMarginCents`, `headroomCents`
- `verdict`, `verdictReason`, `flags`, `missingEvidence`, `gatePassed`
- `basisLine`, `basisDetail`, counts and exclusion totals

Hard holds and thin-evidence holds leave `ceilingCents = null`.

## Interface compilation

1. **Spec:** `openui generate src/lib/openui-library.tsx --spec --out src/generated/openui.spec.json` runs in `predev` and `build`. The generated spec contains component signatures, functions and the JSON Schema used by the audit.
2. **Prompt:** `systemPrompt()` calls `generateSystemPrompt` with the spec, two tool schemas (`run_list`, `lock_bid`), the canonical tested example as both `examples` and `toolExamples`, a preamble and strict rules: exact structure and variable names, no data literals, only policy defaults and brief text may vary.
3. **User message:** title, lot count, cash cap, ZIP and the policy defaults. No comps, prices, VINs or fees are sent to the model.
4. **Stream:** `streamProgram` forwards OpenRouter SSE text deltas as a plain-text response. The client accumulates them into `<Renderer />`, so the run sheet shell appears before rows resolve.
5. **Audit:** `auditProgram` parses with `createParser(spec.schema, spec.root)` and checks:
   - parser errors, root/rootExpression, completeness, unresolved references;
   - required variables (`activeLot`, `showCard`, `marginPct`, `recon`, `titleHaircutPct`, `negHaircutPct`, `rev`, `bidSeen`) and their defaults matching the committed run policy;
   - queries include `run_list`; mutations include `lock_bid`;
   - data-like numeric literals: tokens ≥ 1000 outside variable defaults that are not allowed policy/brief values and not years; plus currency strings outside the `BidDesk` meta line.
6. **Repair & fallback:** On audit failure, the client requests one repair attempt with the audit errors. If it still fails, `buildProgram(values)` supplies the standard deterministic layout and the UI labels it. The same fallback is used if the model service is unavailable.

### OpenUI runtime notes

- The renderer library is created once at module scope so the parser is not restarted on every render.
- `run_list` is a Query with a reactive `rev` argument. Excluding a comp or editing bid seen bumps `$rev`, which re-runs `run_list` against `runStore`; `@Evaluate` then recomputes affected numbers.
- `lock_bid` is a Mutation. Its ref resolves to `{status, data|error}`. `Action([@Run(lock), @Set($showCard, true)])` only advances to `$showCard = true` when the mutation succeeds; if the mutation fails, later steps do not run.
- Returning to the run sheet or closing the yard card runs `@Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)` so the run sheet shows committed-policy ceilings, not a previous What-if.
- Inline `@Each` component props are not Zod-defaulted by the runtime; components default optional props defensively in JS. Whole-object props use `z.any()` to keep the schema flat and reliable.

## Live Monid client

`monidRun(provider, endpoint, input, opts)`:

- `POST {MONID_BASE_URL}/v1/run` with `{ provider, endpoint, input, maxCost }`. If a response indicates `maxCost` is unsupported, it retries once without it.
- Envelope candidates: `queryParams`, flat, then `body` (or `body`, flat, `queryParams` for `anyapi`). A 400/404/405/415/422 or provider 404 is treated as a possible envelope mismatch; the first working style is cached per provider+endpoint. `MONID_INPUT_STYLE` forces one style.
- Handles synchronous `{status:"COMPLETED", output}` and 202 / `runId` polling (`GET /v1/runs/:id`).
- Maps 401/403 to auth error, 402 / `BLOCKED` / `MAX_COST_EXCEEDED` to budget error, 429 to rate limit, and other provider errors to `MonidError`.
- Public responses are cached in module memory for one hour (keyed by provider, endpoint, input and style); concurrent identical calls share one in-flight promise. Cache hits report cost 0 and `cached: true`.
- Normalizers (`normalizeDetail`, `normalizeAskRow`, `normalizeEndedRow`) search nested payloads for common key spellings, coerce string-typed numbers/currency, parse location state, infer title class, and fall back to the title string for year/make/model.
- `fetchLiveRun` runs up to 3 lots concurrently, one detail call per lot with prefixed/bare lot-number fallback, then parallel search/similar/Carfax calls. Per-lot failures become an error lot; preview rows are never substituted.

## Rate limits and spend controls

- Preview runs: 90 per 10 minutes per client key.
- Live runs: 15 per 10 minutes per client key plus `DAILY_LIVE_RUN_LIMIT` (default 80) live runs per server instance per UTC day.
- Interface generation: 40 per 10 minutes per client key.
- Audit: 160 per 10 minutes; lock: 80 per 10 minutes.
- Monid calls: per-call `maxCost` caps (detail $0.03, others $0.02). One-hour cache reduces repeats.

These are in-memory backstops. For public multi-instance traffic, use a shared rate-limit store and set a workspace spend cap in Monid.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Provider fails for one lot | Lot marked `dataStatus: "error"`, evidence empty, verdict `NO CEILING`, honest error card; other lots proceed |
| Provider auth fails for every call | `/api/runs` returns 502 `MONID_AUTH`; composer shows the error |
| Monid budget hit | `/api/runs` returns 402 `MONID_BUDGET`; composer tells the user to check the workspace balance |
| Thin comps | `CHECK` with missing evidence named; no point ceiling; lock hidden |
| Water / non-repairable / unsupported profile | `NO CEILING` with a concise flag and reason; lock hidden |
| Model unavailable or invalid key | Standard deterministic layout; sheet fully operable; notice shown |
| Program fails audit | One repair attempt; then standard layout, labelled |
| Lock mismatch or tampered snapshot | 409 with a clear message; no yard card; error shown in the board |
| What-if without override | Lock disabled in UI and refused server-side (`WHATIF_BLOCKED`) |
| Saved run under a rotated signing secret | Lock returns `SNAPSHOT_INVALID`; rebuild the run from fresh data |

## Testing strategy

- Pure unit tests cover the fee schedule, solver properties, preview fixtures, brief parsing, OpenUI parse/audit and Monid normalizers.
- A local HTTP mock of `/v1/run` exercises the Monid client end to end: envelope fallback, caching, a full live run fixture through selection/math, and budget errors.
- Playwright drives the deployed-style production server in preview mode: sample build, comp exclusion, What-if blocking, policy reset, sealed lock and yard card, saved-run reload, mobile width.
- The optional live probe (`RUN_LIVE_MODEL_TESTS=1`) compares model reliability over varied briefs; it is skipped in CI.

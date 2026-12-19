# BidCeiling

**The walk-away desk for salvage auctions.**

[![Live desk](https://img.shields.io/badge/live-bidceiling.vercel.app-111614?style=flat-square)](https://bidceiling.vercel.app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-111614?style=flat-square)](https://nextjs.org)
[![OpenUI 1.3](https://img.shields.io/badge/OpenUI-1.3.1-E8A13A?style=flat-square)](https://www.openui.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-1E6B4B?style=flat-square)](LICENSE)

BidCeiling turns a Copart or IAAI run list into a dated, evidence-backed walk-away ceiling per lot. Paste the list; the desk pulls live lot facts, ended bids, similar lots and same-trim retail asks; composes a bid sheet, an underwriting board and an auction-day card with OpenUI; and recomputes every lock on the server from sealed rows.

**The auction estimate is not a sold price.** BidCeiling never treats it like one.

![BidCeiling run sheet](docs/screenshots/desk.png)

## What it does

- **Paste a run list** with lot numbers or VINs, cash cap, target margin and ZIP.
- **Pull live evidence** through [Monid](https://monid.ai): Bid.Cars lot detail, ended bids and similar lots; Carfax same-trim asks around your ZIP. Every row records provider, endpoint, fetch time and cost.
- **Underwrite one lot** with two exit anchors, the published Copart non-licensed salvage fee schedule, transport, recon reserve and your committed margin. Excluding a wrong comp updates the medians, ceiling, headroom and verdict in the browser with no model call.
- **Commit policy before you explore.** Changing margin, recon or a haircut enters a watermarked What-if state that cannot lock. An override needs a typed reason and prints on the card.
- **Lock a ceiling** only after the server re-derives it from the sealed snapshot and agrees within one cent. The result is a phone-sized yard card with the stop rule, plus a full-screen **Yard board** for the shop TV or the lane.
- **Refuse the number** when the evidence gate is short. A point ceiling requires at least five in-band asks and three in-band ended bids; water/flood, non-repairable, clean-title, unsupported auctions and missing transport fail closed.

### Screens

| Underwriting board | Auction-day card |
| --- | --- |
| ![Underwriting board](docs/screenshots/board.png) | ![Yard card](docs/screenshots/yard-card.png) |

| Interface program & audit | Data provenance |
| --- | --- |
| ![OpenUI program](docs/screenshots/program.png) | ![Provenance](docs/screenshots/provenance.png) |

| Yard board | Mobile desk |
| --- | --- |
| ![Yard board](docs/screenshots/yard-board.png) | ![Mobile desk](docs/screenshots/mobile-desk.png) |

| Landing |
| --- |
| ![Landing](docs/screenshots/landing.png) |

## How a ceiling is computed

Everything is integer cents, on a $25 bid grid. One shared module (`src/lib/bid-math.ts`) runs in both the browser and the lock route.

```
askExit      = askMedian × (1 − titleHaircut%) × (1 − negotiationHaircut%)
clearingExit = endedMedian + valueAddEdge
exitUsed     = min(askExit, clearingExit)                  # lower anchor binds
budget       = exitUsed × (1 − targetMargin%) − reconReserve − transportEstimate
ceiling      = largest $25 bid where bid + feesAt(bid) ≤ budget
```

- **Ask anchor** — Carfax retail asks, exact year, normalized trim, odometer ±15%, distance ≤75 mi, outlier check. Labelled **ASK**.
- **Clearing anchor** — Bid.Cars ended bids (final bid present), same year/trim, damage class, odometer ±25%, Sun Belt state, deduped. Labelled **ENDED BID** unless a sales-history feed confirms a completed sale. Plus your committed value-add edge over a wholesale clearing buyer.
- **Evidence gate** — at least **5 in-band asks** and **3 in-band ended bids**. Otherwise the lot holds with `CHECK` and names what is missing.
- **Hard holds** — water/flood damage, non-repairable or parts-only title, clean-title or unsupported auction fee profile, incomplete lot facts, missing transport, or no positive ceiling at the current policy → `NO CEILING`.
- **Verdict** — `BID` when a ceiling exists and clears the bid seen; `PASS` when the bid seen is above it.

### Fee profile

Default: **Copart U.S. non-licensed · salvage title · secured funds · live online bid (Dec 2026)**.

| Line | Basis |
| --- | --- |
| Buyer fee | Published tiered flat fee by final bid for a non-clean secured title; 7.5% above $15,000 |
| Virtual bid (live) | Published live online bid tiers for a non-clean title ($0–$160 by high bid) |
| Gate fee | $95 on all Copart standard-vehicle purchases |
| Environmental fee | $15 per item sold |
| Title fulfillment | Copart base $20 title fulfillment fee by default (policy-editable; state title/mailing fees vary) |

Storage, late-payment and relist fees, yard-specific charges, heavy vehicles, CrashedToys, unsecured payments and state title fees above the allowance are **not included**. Clean-title, heavy and IAAI lots fail closed under this workspace profile. Confirm the final invoice with the auction — overstating fees only lowers the ceiling.

## Trust model

1. **No model-written prices.** The interface compiler writes layout, reactive variables, a `run_list` Query, a `lock_bid` Mutation and component wiring. It never writes a lot fact, comparable price, fee, ceiling or currency figure from data. A server audit parses every generated program with `createParser` and scans for data-like numeric literals.
2. **Evidence you can challenge.** Every comparable row is in or out with a written reason. Toggling a row bumps a revision variable, re-runs `run_list` against the sealed snapshot and re-evaluates the ceiling through `@Evaluate` in the browser.
3. **Policy first, What-if second.** The AssumptionPanel binds reactive `$marginPct`, `$recon`, `$titleHaircutPct` and `$negHaircutPct`. Any deviation enters What-if, shows a watermark and blocks the lock. Reset to policy or arm an override with a reason; the reason prints on the yard card.
4. **Sealed snapshots.** When a run is built, each lot row and its raw comparable rows are signed with a server HMAC-SHA256. The browser may change inclusion toggles, bid seen and assumptions, but not raw prices or lot facts.
5. **Server parity.** `/api/lock` verifies the seal, recomputes evidence medians, both anchors, the fee schedule, the ceiling solver, margin, verdict and basis from the sealed rows, and refuses a lock if the server ceiling differs from the browser ceiling by more than one cent.
6. **Honest boundaries.** Bid seen is a snapshot (“as of 14:02 UTC”), editable at the yard; it is never presented as a live auction feed. Ended bids are not called settled sales without a confirmed sales-history feed. Provider failures fail closed; preview rows never enter a live run.
7. **Resilient interface.** If the compiler fails or its program fails audit once, the server audit repairs it; if it still fails, the standard deterministic layout is shown and labelled. The desk remains fully operable.

## Interface composition with OpenUI

Each run is a fresh [OpenUI Lang](https://www.openui.com) program rendered by `@openuidev/react-lang@1.3.1`. The custom library in `src/lib/openui-library.tsx` exposes six components and four pure functions:

| Export | Role |
| --- | --- |
| `BidDesk` | Run-sheet root: title, meta, totals, budget meter, lot cards, provenance footer |
| `LotCard` | Per-lot verdict card (BID / PASS / CHECK / NO CEILING), bid seen, max bid, headroom, flags, comps |
| `Board` | Single-lot screen: back, header, bid seen field, waterfall, assumptions, gates, comparable ledger, lock action |
| `AssumptionPanel` | Reactive what-if sliders for `$marginPct`, `$recon`, `$titleHaircutPct`, `$negHaircutPct`, policy reset and override |
| `ActionButton` | Action trigger; the `lock` kind is automatically blocked during What-if unless an override is armed |
| `AuctionCard` | Phone-sized yard card rendered from `lock.data` after server parity |
| `@Evaluate` | Full BidNumbers from one `LotView` + assumptions (shared `evaluateLot`) |
| `@RunTotals` | Run-sheet totals and cap meter |
| `@FindLot` | Active row lookup by lot id |
| `@Money` | USD formatting |

The generated program for a run looks like this (streamed live into the page):

```text
$activeLot = ""
$showCard = false
$marginPct = 28
$recon = 3200
$titleHaircutPct = 15
$negHaircutPct = 8
$rev = 0
$bidSeen = 0
root = $activeLot == "" ? runSheet : ($showCard ? auctionCard : lotBoard)
lots = Query("run_list", {rev: $rev}, {rows: []})
runSheet = BidDesk("Wednesday Atlanta run", "3 lots · $18,000 cash cap · 28% target margin · ZIP 30301", @RunTotals(lots.rows, $marginPct, $recon, $titleHaircutPct, $negHaircutPct), @Each(lots.rows, "l", LotCard(l, @Evaluate(l, $marginPct, $recon, $titleHaircutPct, $negHaircutPct), @Set($activeLot, l.lotId))), "Copart non-licensed salvage profile · secured funds · live online bid")
activeRow = @FindLot(lots.rows, $activeLot)
activeBid = @Evaluate(activeRow, $marginPct, $recon, $titleHaircutPct, $negHaircutPct, $bidSeen)
panel = AssumptionPanel($marginPct, $recon, $titleHaircutPct, $negHaircutPct)
lock = Mutation("lock_bid", {lotId: $activeLot, marginPct: $marginPct, recon: $recon, titleHaircutPct: $titleHaircutPct, negHaircutPct: $negHaircutPct, bidSeen: $bidSeen})
lockBtn = ActionButton("Lock ceiling", Action([@Run(lock), @Set($showCard, true)]), "lock")
backToRun = Action([@Set($activeLot, ""), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)])
lotBoard = Board(activeRow, activeBid, panel, $bidSeen, $rev, [lockBtn], backToRun)
auctionCard = AuctionCard(lock.data, Action([@Set($showCard, false), @Set($activeLot, ""), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)]))
```

`npm run generate:spec` exports the library specification consumed by `generateSystemPrompt` in the backend; `@openuidev/cli@0.6.6` generates it. Queries wait for the model stream to finish, so data is prefetched in parallel at submit and resolves immediately through the tool provider when the stream closes. The server prompt includes tool schemas and the tested example; the audit in `src/lib/audit.ts` rejects missing tools, missing variables, a policy default that drifts from the committed run, and invented numeric literals.

- **Model:** `deepseek/deepseek-v4.1-flash-1214` by default (fast, low cost, clean parses across all development briefs). Set `OPENUI_MODEL` to any OpenRouter model if you prefer.
- **Transport:** OpenRouter chat completions with streaming (`OPENROUTER_API_KEY`). Any OpenAI-compatible provider works by setting `OPENROUTER_BASE_URL` and `OPENROUTER_API_KEY` / `OPENAI_API_KEY`.

## Live market data via Monid

Live runs are enabled when `MONID_API_KEY` is set. All calls run server-side with per-call cost caps, a one-hour in-memory cache and a provenance record.

| Purpose | Provider · endpoint | Listed price | Notes |
| --- | --- | --- | --- |
| Lot facts | `bid.cars /get_listing_details` | $0.02 / call | One per subject lot: current bid, final bid, transport estimate, retail estimate, VIN/spec, damage, title/sale document, odometer, location, URL |
| Ended bids | `bid.cars /search_listings` | $0.01 / call | Up to 50 lots for the year/model. The provider’s sold filter is not relied on; final bids are read per row. No location filter, so the Sun Belt rule is applied in our selector |
| Similar lots | `bid.cars /get_similar_lots` | $0.01 / call | Recent same-model sales merged into the ended-bid set |
| Retail asks | `carfax /search_used_car_listings` | $0.01 / call | Asks near the run ZIP. Year filters can leak and trim is facet-matched, so rows are re-checked and filtered locally |
| Optional sales history | `bid.cars /get_sales_history` | $0.01 / call | Enable with `MONID_ENABLE_SALES_HISTORY=1`; rows are marked by sales-history basis |

A typical three-lot sheet is about 12 calls (~$0.15 list; less when responses are cached). The provenance drawer shows actual cost, cache hits, fetch time and status per call.

**Preview mode:** with no `MONID_API_KEY`, the desk runs a bundled three-lot preview dataset (`84123456`, `84900211`, `85541007`) through the same selector, gates, fee schedule and math. Preview rows are labelled everywhere and never enter a live run.

Because provider input field names can vary by deployment, the Monid client (`src/lib/monid.ts`) tries common request envelopes (`queryParams`, flat, `body`) and learns the working one per endpoint, and the normalizers are intentionally tolerant of common field naming and string-typed numbers. Run the probe once in your workspace to confirm:

```bash
MONID_API_KEY=monid_live_... npm run probe:monid -- --lot 1-84123456 --zip 30301 --make Toyota --model Camry --year 2021
```

The probe calls the free inspect endpoint for each endpoint, performs one small paid probe each, prints the field names it found and can save raw responses with `--out fixtures/monid-probe`.

## Architecture

```
src/
  app/
    page.tsx                 Landing page (computed real preview numbers)
    desk/                    Client workspace (composer, run view, drawers)
    docs/ security/ about/ terms/ privacy/ status/
    api/
      runs/                  Parse brief, fetch evidence (live or preview), seal rows
      generate/              Build OpenUI prompt + stream OpenUI Lang from the model
      audit/                 Parse program against library schema + literal scan
      lock/                  Verify seal, recompute ceiling, parity gate, yard card
      health/                Deployment diagnostics (no secrets)
  components/                Site nav, footer, logo, page shell
  lib/
    bid-math.ts              Two anchors, solver, verdicts, totals (shared browser + server)
    fees.ts                  Copart non-licensed salvage secured live schedule
    comp-selection.ts        In-band filters, exclusion reasons, medians
    monid.ts                 Monid client: envelopes, cache, normalizers, live run
    preview-data.ts          Bundled preview lots and comps
    parse-brief.ts           Run-brief parser
    policy.ts                Policy normalization and brief overrides
    signing.ts               HMAC snapshot sealing and verification
    openui-library.tsx       OpenUI components + custom functions
    openui-prompt.ts         System prompt, tools, example, user message
    program-format.ts        Deterministic program template + values
    audit.ts                 Program schema check + data-literal scan
    generate.ts              Streaming model client
    rate-limit.ts            Per-client limits + daily live-run budget
    client-store.ts          Local policy and saved runs (localStorage)
  generated/openui.spec.json Exported library specification (regenerate on build)
```

Detailed request flow, data contracts and failure modes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Request lifecycle**

1. `POST /api/runs` parses the brief, merges policy overrides, fetches evidence (live Monid or preview), selects in-band rows, seals each lot snapshot and returns `{run, meta}`.
2. In parallel, `POST /api/generate` streams an OpenUI Lang program into the Renderer. The model receives only the title, lot count, cap, margin, ZIP and policy defaults.
3. When the stream closes, `run_list` resolves from the prefetched rows through the client tool provider; `@Evaluate` computes every ceiling in the browser.
4. `POST /api/audit` validates the program and reports data literals, statements, tools and variables.
5. `POST /api/lock` verifies the seal, recomputes the ceiling from the sealed rows and refuses any mismatch over one cent or any unrecorded What-if values.

## Getting started

**Requirements:** Node.js ≥ 22.13, npm. No database, no accounts.

```bash
git clone https://github.com/NSEVEjk0/bidceiling.git
cd bidceiling
npm install
cp .env.example .env.local
npm run dev
```

Open `http://127.0.0.1:3000`. The preview workspace works with **no keys at all**:

- Without `OPENROUTER_API_KEY`, runs use the standard deterministic layout and remain fully operable.
- Without `MONID_API_KEY`, runs use the bundled preview dataset.
- Add both keys to see a freshly composed interface and live Bid.Cars + Carfax evidence.

### Enabling live data and model composition

1. **Model:** create an [OpenRouter](https://openrouter.ai) key (or use any OpenAI-compatible provider) and set `OPENROUTER_API_KEY`. Default model: `deepseek/deepseek-v4.1-flash-1214`.
2. **Market data:** create a [Monid](https://app.monid.ai/access/api-keys) API key with credit and set `MONID_API_KEY`. Run `npm run probe:monid -- --lot <lot> --zip <zip> --make <make> --model <model> --year <year>` to confirm field names in your workspace. If your gateway needs a specific request envelope, set `MONID_INPUT_STYLE=queryParams|flat|body`.
3. **Signing:** set a long random `BIDCEILING_SIGNING_SECRET`. Without it, a development fallback secret is used and snapshots are not valid across deployments.
4. Optional: `DAILY_LIVE_RUN_LIMIT` (default 80) caps live runs per server instance; `BIDCEILING_PREVIEW=1` forces preview mode even when a Monid key is present; `MONID_ENABLE_SALES_HISTORY=1` adds the optional sales-history call.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Generate the OpenUI spec and start the dev server |
| `npm run build` | Generate the spec and build for production |
| `npm run start` | Start the production server (port 3000) |
| `npm run typecheck` | TypeScript strict check |
| `npm test` | Vitest unit + mock-gateway suite |
| `npm run test:e2e` | Playwright end-to-end suite against the desk |
| `npm run probe:monid` | Inspect + one-call Monid probe for a real lot |
| `npm run mock:monid` | Start a local Monid-compatible mock gateway (port 4010) |
| `npm run screenshots` | Re-capture the README and OG screenshots |

## Testing

```bash
npm run typecheck
npm test
npm run build
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chrome npm run test:e2e
```

- **Math and fees** (`tests/bid-math.test.ts`): tier boundaries, solver maximality and feasibility across a deterministic 800-case grid, integer-cent invariants, the $7,525 Camry fixture, the $6,100 → $5,975 Civic exclusion flip, the RAV4 water hold, evidence-gate holds, cap totals.
- **Parsing and preview runs** (`tests/parse-brief.test.ts`): lot/cap/margin/ZIP parsing, cash amounts not mistaken for lots, preview run shape, unknown-lot errors.
- **OpenUI program** (`tests/openui.test.ts`): canonical program parses cleanly with 0 data literals and required variables/tools; tampered prices, missing tools and missing variables fail audit.
- **Monid adapter** (`tests/monid.test.ts`): normalizers for detail/search/Carfax payloads, envelope fallback and caching against a local mock gateway, a full live run fixture flowing through the same gates and math, and budget-error surfacing.
- **End-to-end** (`e2e/workspace.spec.ts`): landing, preview desk build, Civic exclusion flip, What-if lock block, policy reset, server-parity lock, yard card and yard board, RAV4 hold, saved-run persistence, mobile width.
- **Live model reliability** (optional): `RUN_LIVE_MODEL_TESTS=1 npm test -- tests/live-model.probe.test.ts` compares six varied briefs across models; development runs were 6/6 clean on both DeepSeek V4.1 Flash and Gemini 3.7 Flash.

The end-to-end suite passes with no LLM key (standard layout) or with one (composed layout).

## Deployment

The app deploys to Vercel with no database. Set the environment variables in the project, then deploy:

```bash
vercel --prod
```

Required for full functionality: `OPENROUTER_API_KEY` and `MONID_API_KEY`. Strongly recommended: `BIDCEILING_SIGNING_SECRET` (long random string), `OPENUI_MODEL`, and `NEXT_PUBLIC_SITE_URL` (used in metadata, sitemap and robots). Preview-only deployment is valid with no keys.

Notes:
- Snapshot sealing uses `node:crypto`; API routes pin the Node.js runtime.
- Rate limits and caches are in-memory per server instance. They are a backstop, not a billing system; use a shared store or gateway-level spend cap for multi-instance production traffic.
- The lock route verifies rows cryptographically but does not persist lock records in a database on this deployment. Add a datastore for multi-user audit history.
- Local storage holds saved runs and policy; there are no user accounts.

## Known limits

- **Decision support, not an appraisal.** Recon and title risk are yours to confirm. The auction invoice is the source of truth on fees.
- **Profile scope.** Only Copart standard vehicles with a non-clean title, secured funds and a live online bid are enabled. Clean-title, heavy, CrashedToys and IAAI lots fail closed.
- **Ended is not sold.** Without a confirmed sales-history feed, auction rows are labelled ended bids. A final bid may not have met reserve or may have been re-listed.
- **Bid seen is a snapshot.** Update it at the yard; the desk compares against the number you enter.
- **Transport is an estimate** from the lot detail provider, not a booked quote.
- **Coverage varies.** Thin comps produce a hold by design.
- **No auction integration.** BidCeiling never places a bid, holds auction credentials or connects to an auction account.
- **Not affiliated** with Copart, IAAI, Carfax, Bid.Cars or Monid. Trademarks belong to their owners.

## License

MIT — see [LICENSE](LICENSE). Security reports: [SECURITY.md](SECURITY.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

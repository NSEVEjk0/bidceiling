import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Documentation",
  description: "How BidCeiling builds a walk-away ceiling, what the data and fee profile cover, and how the OpenUI interface program works.",
};

const nav = [
  { href: "#start", label: "Getting started" },
  { href: "#ceilings", label: "How ceilings work" },
  { href: "#evidence", label: "Comparable evidence" },
  { href: "#fees", label: "Fee profile" },
  { href: "#policy", label: "Policy & what-if" },
  { href: "#lock", label: "Locking a ceiling" },
  { href: "#data", label: "Live data & preview" },
  { href: "#program", label: "The interface program" },
  { href: "#limits", label: "Known limits" },
];

export default function DocsPage() {
  return (
    <PageShell
      eyebrow="Documentation"
      title="How BidCeiling works."
      lede="A run sheet is a commitment device. This is the exact method behind every number, every gate and every locked card."
      meta="Version 1.0 · Updated 19 December 2026"
      aside={
        <nav className="docs-nav" aria-label="On this page">
          <span>On this page</span>
          {nav.map((n) => (
            <a key={n.href} href={n.href}>
              {n.label}
            </a>
          ))}
          <Link href="/desk" className="docs-nav__cta">
            Open the desk →
          </Link>
        </nav>
      }
    >
      <section id="start">
        <h2>Getting started</h2>
        <p>
          Open the <Link href="/desk">desk</Link>. Paste a run list with one or more lot numbers (6–9 digits, optionally prefixed <code>1-</code> or <code>0-</code>), a cash
          cap, a target margin and a ZIP. Set the workspace policy once — target margin, recon reserve, title and negotiation haircuts, value-add edge and cash cap
          — and press <strong>Build bid sheet</strong>.
        </p>
        <ol>
          <li>
            <strong>Evidence is pulled first.</strong> Lot facts, ended bids, similar lots and retail asks are fetched from the data gateway with a provider,
            endpoint, fetch time and cost attached. In the preview workspace, a bundled three-lot dataset is used and labelled.
          </li>
          <li>
            <strong>The interface is composed.</strong> OpenUI writes a program for this run from the BidCeiling component library: a run sheet, an underwriting
            board and an auction-day card. The program streams into the page.
          </li>
          <li>
            <strong>You underwrite.</strong> Open a lot, audit the comparable rows, adjust the bid you see at the lane, and watch the ceiling, headroom and verdict
            recompute in the browser. The model is not called again.
          </li>
          <li>
            <strong>You lock.</strong> Committed policy can lock; what-if cannot. The server re-derives the ceiling from the sealed rows and issues a yard card
            only if the numbers agree.
          </li>
        </ol>
        <div className="doc-callout">
          <strong>Preview vs. live.</strong> The preview workspace accepts the sample lots <code>84123456</code>, <code>84900211</code> and <code>85541007</code>. Live
          runs activate when the server has a Monid API key and fetch Bid.Cars and Carfax data for any supported lot.
        </div>
      </section>

      <section id="ceilings">
        <h2>How ceilings work</h2>
        <p>
          A ceiling is the largest bid at which the lot still clears your committed margin after the exit value you can defend, recon, transport and complete
          fees. Two anchors bound the exit value. The lower anchor wins, and the basis line names which one bound.
        </p>
        <h3>1. Ask anchor</h3>
        <p>
          The median of in-band retail asks from Carfax, labelled <span className="doc-tag doc-tag--ask">ASK</span>, reduced by the policy title haircut and
          negotiation haircut:
        </p>
        <pre className="doc-code">askExit = askMedian × (1 − titleHaircut%) × (1 − negotiationHaircut%)</pre>
        <p>
          The ask anchor answers: “If the retail market is where these asks say it is, and I discount for a rebuilt title and normal negotiation, what is my
          exit?”
        </p>
        <h3>2. Clearing anchor</h3>
        <p>
          The median of in-band ended bids from Bid.Cars, labelled <span className="doc-tag doc-tag--ended">ENDED BID</span>, plus the policy value-add edge:
        </p>
        <pre className="doc-code">clearingExit = endedMedian + valueAddEdge</pre>
        <p>
          The clearing anchor answers: “What did similar damaged lots actually clear for, plus the retail value my shop adds over a wholesale clearing buyer?”
          It is a discipline check on optimistic retail assumptions.
        </p>
        <h3>3. Exit and max bid</h3>
        <pre className="doc-code">exitUsed = min(askExit, clearingExit)
budget = exitUsed × (1 − targetMargin%) − reconReserve − transportEstimate
ceiling = largest $25 bid where bid + feesAt(bid) ≤ budget</pre>
        <p>
          Fees are piecewise and rise with the bid, so the ceiling is solved by binary search in integer cents on a $25 grid. The solver returns the largest
          feasible step: the next $25 step either breaks the fee schedule or breaks the target margin. The ceiling is never grandfathered above a tier jump.
        </p>
        <p>
          At the ceiling, the sheet also reports the <strong>actual margin retained</strong>. Because bids move in $25 steps, actual margin can be a few dollars
          above target — never below it.
        </p>
        <h3>Verdicts</h3>
        <ul>
          <li>
            <strong>BID</strong> — a point ceiling exists and it is at or above the bid seen.
          </li>
          <li>
            <strong>PASS</strong> — a point ceiling exists and the bid seen is above it.
          </li>
          <li>
            <strong>CHECK</strong> — the evidence gate is not met. No point ceiling is printed; the sheet names the missing asks or ended bids.
          </li>
          <li>
            <strong>NO CEILING</strong> — a hard hold: water/flood damage, non-repairable title, a clean-title or unsupported auction fee profile, incomplete
            facts, missing transport, or no positive ceiling at this policy.
          </li>
        </ul>
      </section>

      <section id="evidence">
        <h2>Comparable evidence</h2>
        <p>Every row is either in or out, with a written reason. You can override any decision; the reason log updates and the medians, ceiling, headroom and verdict recompute immediately.</p>
        <h3>Retail asks (Carfax)</h3>
        <ul>
          <li>Exact model year. Provider year filters can leak; the year is checked on each row.</li>
          <li>Normalized trim equal to the subject lot. “SE” does not match “SE Sport”.</li>
          <li>Odometer within ±15% of the subject lot.</li>
          <li>Distance at or under 75 miles from the run ZIP, when a distance is present.</li>
          <li>Outlier check: with five or more in-band asks, a row more than 40% above or below the in-band median is excluded as an outlier.</li>
        </ul>
        <h3>Ended bids (Bid.Cars)</h3>
        <ul>
          <li>A final bid must be present. Rows with no final bid are excluded as “not ended”.</li>
          <li>Same model year and trim when present; damage class must match the subject lot’s primary damage class.</li>
          <li>Odometer within ±25% of the subject lot.</li>
          <li>Location inside the Sun Belt state set (GA, AL, FL, TN, SC, NC, MS, LA, TX) when a state is present.</li>
          <li>The subject lot is excluded from its own comps; duplicate rows are collapsed.</li>
          <li>Similar lots and, when enabled, sales history rows are merged in and marked by match basis.</li>
        </ul>
        <p>
          <strong>Ended is not the same as sold.</strong> A final bid on an auction search row is labelled ENDED BID unless the sales history feed confirms a
          completed sale. We do not call rows “settled” when we cannot prove settlement.
        </p>
        <h3>Evidence gates</h3>
        <p>
          A point ceiling requires at least <strong>five in-band asks</strong> and <strong>three in-band ended bids</strong>. This is deliberately strict: a
          ceiling built on one comp is a guess wearing a number. When a gate is short, the lot holds with CHECK and names what is missing.
        </p>
      </section>

      <section id="fees">
        <h2>Fee profile</h2>
        <p>
          The default profile is the Copart U.S. non-licensed fee schedule for a standard vehicle with a non-clean (salvage) title, secured funds and a live
          online bid. It is dated and shown on every sheet and yard card.
        </p>
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th>Line</th>
                <th>How it is computed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Buyer fee</td>
                <td>Published flat tiers by final bid for a non-clean secured title; 7.5% of the final bid above $15,000.</td>
              </tr>
              <tr>
                <td>Virtual bid (live)</td>
                <td>Published live online bid tiers for a non-clean title: $0 at or under $99.99, rising to $160 at $8,000 and above.</td>
              </tr>
              <tr>
                <td>Gate fee</td>
                <td>$95 on all Copart standard-vehicle purchases.</td>
              </tr>
              <tr>
                <td>Environmental fee</td>
                <td>$15 per item sold.</td>
              </tr>
              <tr>
                <td>Title fulfillment</td>
                <td>Copart base $20 title fulfillment fee included by default. State title and mailing fees vary; adjust in policy.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          <strong>Not included:</strong> storage, late-payment and relist fees, yard-specific charges, state title or mailing fees above the allowance, heavy vehicles, CrashedToys lots,
          unsecured payment methods, and any negotiated fees. Clean-title and IAAI lots fail closed under this workspace profile. Always confirm the final
          invoice with the auction; overstating fees only lowers the ceiling, which is the conservative direction.
        </p>
      </section>

      <section id="policy">
        <h2>Policy, what-if and overrides</h2>
        <p>
          Policy is the set of assumptions you commit to before a run: target margin, recon reserve, title haircut, negotiation haircut, value-add edge, cash
          cap, default ZIP and title fulfillment allowance. Saving a change creates a new numbered policy version for future runs. An open run keeps the policy snapshot it
          started with.
        </p>
        <p>
          Inside a lot, the <strong>AssumptionPanel</strong> lets you explore different margin, recon and haircut values. Any change turns the screen into{" "}
          <strong>What-if</strong>: a watermark appears, the basis is marked what-if, and the lock button is disabled. Nothing in What-if can lock or print.
        </p>
        <p>
          To lock a different set of assumptions, reset to policy or enter a short override reason. The override is recorded on the locked card. This is the
          difference between a decision and a rationalization: exploration is free, commitment is explicit.
        </p>
      </section>

      <section id="lock">
        <h2>Locking a ceiling</h2>
        <p>When you lock a ceiling, four things happen:</p>
        <ol>
          <li>
            <strong>Integrity check.</strong> Each lot row and comparable set was sealed with a server HMAC signature when pulled. The lock route verifies the
            seal before trusting any row.
          </li>
          <li>
            <strong>Independent recompute.</strong> The server recomputes medians, anchors, fee tiers, the ceiling solver, verdict and basis from the sealed rows,
            the submitted assumptions and the current inclusion toggles. It does not trust the browser’s ceiling.
          </li>
          <li>
            <strong>Parity gate.</strong> If the server ceiling differs from the client ceiling by more than one cent, the lock is refused and the sheet is
            re-checked. What-if values without an override reason are refused too.
          </li>
          <li>
            <strong>Yard card.</strong> On success, the server issues a locked card with the ceiling, basis line, policy version, fee profile, lock time, parity
            confirmation and stop rule. The card is built for a phone and copies to the clipboard in one tap.
          </li>
        </ol>
        <p>
          The stop rule is the actionable artifact: <em>next bid over the ceiling is a PASS.</em> BidCeiling does not place bids and does not connect to an
          auction account.
        </p>
      </section>

      <section id="data">
        <h2>Live data, preview data and costs</h2>
        <p>
          Live runs route through the <strong>Monid</strong> tool gateway with server-side keys:
        </p>
        <ul>
          <li>
            <strong>Bid.Cars</strong> <code>/get_listing_details</code> ($0.02 per call) — current bid, final bid, transport estimate, estimates, VIN and specs,
            damage, title/sale document, odometer, location and URL. One call per subject lot.
          </li>
          <li>
            <strong>Bid.Cars</strong> <code>/search_listings</code> ($0.01) — up to 50 lots for the same year and model to build the ended-bid set. The provider’s
            sold filter is not relied on; final bids are read per row. Location is reported, not filtered, so a Sun Belt rule is applied in our selector.
          </li>
          <li>
            <strong>Bid.Cars</strong> <code>/get_similar_lots</code> ($0.01) — recent same-model sales merged into the ended-bid set.
          </li>
          <li>
            <strong>Carfax</strong> <code>/search_used_car_listings</code> ($0.01) — retail asks near the run ZIP. Year and trim filters can be loose or
            facet-matched, so rows are re-checked in code and trim is filtered locally.
          </li>
        </ul>
        <p>
          An optional sales-history call (<code>bid.cars /get_sales_history</code>, $0.01) can be enabled on the server to merge completed sales. A typical
          three-lot sheet is about 12 calls and roughly $0.15. Every call records its actual cost, cache status and fetch time in the provenance ledger.
        </p>
        <p>
          A public response is cached for one hour on the server, keyed by provider, endpoint and normalized input. Cached rows cost nothing and are labelled
          cached. If a provider fails, the lot fails closed; the app never substitutes preview rows into a live run.
        </p>
        <p>
          The preview workspace uses a bundled sample dataset: three lots, full comp sets and the same selector, gates, fee schedule and math. Preview rows are
          labelled everywhere and never represent a live auction.
        </p>
      </section>

      <section id="program">
        <h2>The interface program</h2>
        <p>
          BidCeiling does not ship a static dashboard for the run. For every run, the model writes an <strong>OpenUI Lang</strong> program against our custom
          component library: <code>BidDesk</code>, <code>LotCard</code>, <code>AssumptionPanel</code>, <code>ActionButton</code>, <code>Board</code> and{" "}
          <code>AuctionCard</code>, plus four custom functions (<code>@Evaluate</code>, <code>@RunTotals</code>, <code>@FindLot</code>, <code>@Money</code>).
        </p>
        <pre className="doc-code">{`$activeLot = ""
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
lotBoard = Board(activeRow, activeBid, panel, $bidSeen, $rev, [lockBtn], @Set($activeLot, ""))
auctionCard = AuctionCard(lock.data, Action([@Set($showCard, false), @Set($activeLot, "")]))`}</pre>
        <p>
          The model writes layout, reactive variables, the <code>run_list</code> Query, the <code>lock_bid</code> Mutation and component wiring. It never writes
          a lot fact, comp price, fee, ceiling or currency figure from data. The only numbers it may write are the policy defaults in the brief and the cash cap
          in the meta line.
        </p>
        <p>
          After generation, a server audit parses the program against the library schema, checks that the reactive policy defaults match the committed run, and scans every line for data-like numeric literals. Any program that
          fails the audit is repaired once; if it still fails, the standard layout is used and clearly labelled. The audit badge on the sheet and the Program
          drawer show the data-literal count, statements, tools and reactive variables.
        </p>
        <p>
          Interactions are local: excluding a comp bumps the revision variable, re-running <code>run_list</code> against the sealed snapshot; sliders update
          reactive policy variables and re-evaluate <code>@Evaluate</code> in the browser. Only the lock touches the network, and only to verify.
        </p>
      </section>

      <section id="limits">
        <h2>Known limits and honest boundaries</h2>
        <ul>
          <li>
            <strong>Decision support, not an appraisal.</strong> Ceilings are estimates. Recon and title risk are yours to confirm, and the auction invoice is
            the source of truth on fees.
          </li>
          <li>
            <strong>Fee profile scope.</strong> Only Copart standard vehicles with a non-clean title, secured funds and a live online bid are enabled. Clean-title,
            heavy vehicles, CrashedToys and IAAI fail closed.
          </li>
          <li>
            <strong>Ended bid ≠ settled sale.</strong> Without a confirmed sales-history feed, bid rows are labelled ended bids. A final bid might not have met
            reserve or may have been re-listed; treat it as a clearing check, not a warranty.
          </li>
          <li>
            <strong>Bid seen is a snapshot.</strong> The current bid is what was observed at fetch time. Update it at the yard; the sheet compares against the
            bid you enter.
          </li>
          <li>
            <strong>Transport is an estimate.</strong> The transport figure comes from the lot detail provider and may not be a booked quote to your door.
          </li>
          <li>
            <strong>Provider coverage varies.</strong> Some lots or models have thin asks or no ended bids. That is exactly when the tool should hold, and it
            does.
          </li>
          <li>
            <strong>No live auction integration.</strong> BidCeiling never places a bid, holds a credential or connects to a Copart, IAAI or Bid.Cars account.
          </li>
        </ul>
        <p>
          Questions or corrections? Open an issue on <a href="https://github.com/NSEVEjk0/bidceiling/issues" target="_blank" rel="noreferrer noopener">GitHub</a>{" "}
          or read the <Link href="/security">security notes</Link>.
        </p>
      </section>
    </PageShell>
  );
}

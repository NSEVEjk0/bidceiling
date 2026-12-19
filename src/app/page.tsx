import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  FileText,
  Gauge,
  Lock,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { DEFAULT_POLICY, effectiveFromPolicy, evaluateLotWithPolicy } from "@/lib/bid-math";
import { selectComps } from "@/lib/comp-selection";
import { PREVIEW_BY_ID } from "@/lib/preview-data";
import { formatStamp, usdFromCents } from "@/lib/format";
import type { LotView } from "@/lib/types";

function previewViews() {
  const policy = effectiveFromPolicy(DEFAULT_POLICY);
  const ids = ["84123456", "84900211", "85541007"];
  return ids.map((id) => {
    const f = PREVIEW_BY_ID[id];
    const evidence = selectComps(f.lot, f.asks, f.ended);
    const view: LotView = {
      ...f.lot,
      evidence,
      policyEdgeCents: Math.round(DEFAULT_POLICY.edgeDollars * 100),
      policyTitleFeeCents: Math.round(DEFAULT_POLICY.titleFeeDollars * 100),
      policyCashCapCents: Math.round(DEFAULT_POLICY.cashCapDollars * 100),
      policyVersion: DEFAULT_POLICY.version,
      policyMinEndedBids: DEFAULT_POLICY.minEndedBids,
      policyMinAsks: DEFAULT_POLICY.minAsks,
      bidSeenOverrideCents: null,
    };
    return { view, bid: evaluateLotWithPolicy(view, policy) };
  });
}

export default function LandingPage() {
  const rows = previewViews();
  const camry = rows[0];
  const civic = rows[1];
  const rav4 = rows[2];

  return (
    <>
      <SiteNav />
      <main id="top">
        {/* Hero */}
        <section className="hero">
          <div className="hero__bg" aria-hidden />
          <div className="container hero__grid">
            <div className="hero__copy">
              <div className="eyebrow">
                <span className="eyebrow__line" aria-hidden /> Salvage auction underwriting for independent rebuilders
              </div>
              <h1 className="hero__title">
                The auction estimate is not a <em>sold price.</em>
              </h1>
              <p className="hero__lede">
                BidCeiling turns a Copart or IAAI run list into a walk-away ceiling per lot — built from live ended-bid and same-trim retail comps,
                complete fees, transport, recon and the margin policy you commit to before bidding.
              </p>
              <div className="hero__actions">
                <Link href="/desk" className="btn btn--ink btn--lg">
                  Build a bid sheet <ArrowRight size={17} aria-hidden />
                </Link>
                <Link href="/desk?sample=1" className="btn btn--secondary btn--lg">
                  Try a sample run
                </Link>
              </div>
              <ul className="hero__proof">
                <li>
                  <ShieldCheck size={15} aria-hidden /> Every ceiling opens to its comps
                </li>
                <li>
                  <Scale size={15} aria-hidden /> Ask anchor vs. clearing anchor
                </li>
                <li>
                  <Lock size={15} aria-hidden /> What-if cannot lock
                </li>
              </ul>
              <p className="hero__micro">
                No card required for the preview workspace. Your runs stay in your browser. <Link href="/#how">See how it works ↓</Link>
              </p>
            </div>

            <div className="hero__visual" aria-label="Bid sheet preview">
              <div className="hero-sheet">
                <div className="hero-sheet__bar">
                  <div className="hero-sheet__title">
                    <span className="hero-sheet__dot" aria-hidden />
                    <span>Bid sheet</span>
                    <span className="hero-sheet__sep" aria-hidden />
                    <span>Wednesday Atlanta run</span>
                  </div>
                  <span className="data-badge data-badge--preview">
                    <span className="data-badge__dot" aria-hidden /> Preview dataset
                  </span>
                </div>
                <div className="hero-sheet__meta">
                  <span>3 lots</span>
                  <span>$18,000 cash cap</span>
                  <span>28% target margin</span>
                  <span>Policy v1</span>
                </div>

                <div className="hero-sheet__rows">
                  <div className="hero-row">
                    <div className="hero-row__id">
                      <span className="hero-row__lot">Lot 84123456 · Atlanta, GA</span>
                      <strong>2021 Toyota Camry SE</strong>
                      <span className="hero-row__tags">Front end · Salvage · 34,210 mi</span>
                    </div>
                    <div className="hero-row__nums">
                      <span>Bid seen {usdFromCents(camry.bid.bidSeenCents)}</span>
                      <strong>{usdFromCents(camry.bid.ceilingCents ?? 0)}</strong>
                      <em>+{usdFromCents(camry.bid.headroomCents ?? 0)} headroom</em>
                    </div>
                    <span className="stamp stamp--bid">BID</span>
                  </div>

                  <div className="hero-row hero-row--focus">
                    <div className="hero-row__id">
                      <span className="hero-row__lot">Lot 84900211 · Marietta, GA</span>
                      <strong>2020 Honda Civic EX</strong>
                      <span className="hero-row__tags">Rear end · Salvage · 48,900 mi</span>
                    </div>
                    <div className="hero-row__nums">
                      <span>Bid seen {usdFromCents(civic.bid.bidSeenCents)}</span>
                      <strong>{usdFromCents(civic.bid.ceilingCents ?? 0)}</strong>
                      <em>+{usdFromCents(civic.bid.headroomCents ?? 0)} headroom</em>
                    </div>
                    <span className="stamp stamp--bid">BID</span>
                  </div>

                  <div className="hero-row hero-row--held">
                    <div className="hero-row__id">
                      <span className="hero-row__lot">Lot 85541007 · Savannah, GA</span>
                      <strong>2022 Toyota RAV4 XLE</strong>
                      <span className="hero-row__tags">Water/Flood · Stationary · 22,400 mi</span>
                    </div>
                    <div className="hero-row__nums">
                      <span>Bid seen {usdFromCents(rav4.bid.bidSeenCents)}</span>
                      <strong className="hero-row__none">—</strong>
                      <em>Held for recon</em>
                    </div>
                    <span className="stamp stamp--none">NO CEILING</span>
                  </div>
                </div>

                <div className="hero-sheet__basis">
                  <div>
                    <span className="hero-sheet__basis-label">Basis · Camry</span>
                    <p>
                      Ask anchor {usdFromCents(camry.bid.askExitCents ?? 0, { precise: true })} (6 asks) · Clearing anchor{" "}
                      {usdFromCents(camry.bid.clearingExitCents ?? 0, { precise: true })} (5 ended + edge) · Ask binds
                    </p>
                  </div>
                  <div className="hero-sheet__gate">
                    <ShieldCheck size={14} aria-hidden />
                    <span>0 model-written prices</span>
                  </div>
                </div>

                <div className="hero-sheet__foot">
                  <span>
                    <CircleAlert size={13} aria-hidden /> Exclude the highest in-band ask on the Civic: the ceiling drops to $5,975 and the verdict flips PASS.
                  </span>
                </div>
              </div>
              <div className="hero-chip hero-chip--policy">
                <span className="hero-chip__icon hero-chip__icon--amber">
                  <Lock size={16} aria-hidden />
                </span>
                <div>
                  <strong>Policy committed before bidding</strong>
                  <span>28% margin · $3,200 recon · 15% / 8% haircuts</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem band */}
        <section className="problem" id="product">
          <div className="container">
            <div className="problem__head">
              <div className="eyebrow eyebrow--light">
                <span className="eyebrow__line" aria-hidden /> The midnight spreadsheet
              </div>
              <h2>
                ERV is a guess. Asks are not sales.
                <br />
                The fee sheet is in another tab.
              </h2>
              <p>
                Every run list lands as a wall of lot numbers while the clock is already moving. Start from the auction&apos;s estimated retail value and the
                current bid, then do buyer&apos;s premium, internet fee, gate, title, trucking, recon and margin in your head — or in a spreadsheet built two
                seasons ago. One missed fee or one optimistic comp turns a $2,400 flip into a $300 loss, discovered after the hammer falls.
              </p>
            </div>
            <div className="problem__grid">
              <article className="problem-card">
                <span className="problem-card__num">01</span>
                <FileText size={22} aria-hidden />
                <h3>The auction estimate is not a comp</h3>
                <p>
                  ERV is a valuation field, not a sale. BidCeiling labels it as an estimate and builds the ceiling from rows that actually cleared and asks
                  that actually exist.
                </p>
              </article>
              <article className="problem-card">
                <span className="problem-card__num">02</span>
                <Scale size={22} aria-hidden />
                <h3>An ask is not an ended bid</h3>
                <p>
                  Retail asks and auction clearing prices are different animals. We show both anchors, label which one binds, and let the lower one win.
                </p>
              </article>
              <article className="problem-card">
                <span className="problem-card__num">03</span>
                <SlidersHorizontal size={22} aria-hidden />
                <h3>A ceiling should argue with you</h3>
                <p>
                  Move a slider and the screen turns into What-if. Exclude a comp that does not belong and the basis, ceiling and verdict recompute in
                  front of you. Only committed policy can lock.
                </p>
              </article>
            </div>
            <div className="problem__formula" aria-label="The old way versus BidCeiling">
              <div className="formula-old">
                <span>The old way</span>
                <code>ERV × gut feel − fees you remembered = “I think $10k?”</code>
              </div>
              <ArrowRight size={20} aria-hidden className="formula-arrow" />
              <div className="formula-new">
                <span>BidCeiling</span>
                <code>min(ask exit, clearing exit) − recon − transport − fees − policy margin = max bid</code>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="how" id="how">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">
                <span className="eyebrow__line" aria-hidden /> How it works
              </div>
              <h2>From run list to yard card in one sitting.</h2>
              <p>The interface is composed for each run by OpenUI, then operated by you: tap a lot, audit a comp, change the bid you see at the lane, lock a ceiling.</p>
            </div>
            <div className="how__grid">
              <article className="how-step">
                <div className="how-step__top">
                  <span className="how-step__num">1</span>
                  <span className="how-step__icon">
                    <FileText size={18} aria-hidden />
                  </span>
                </div>
                <h3>Paste the run list</h3>
                <p>
                  Lot numbers or VINs, your cash cap, target margin and ZIP. Set the workspace policy once: margin, recon reserve, title and negotiation
                  haircuts, and the value-add edge over a wholesale clearing buyer.
                </p>
                <div className="how-mini how-mini--brief">
                  <span>Wednesday Atlanta run</span>
                  <code>84123456 · 84900211 · 85541007</code>
                  <em>$18,000 cap · 28% margin · ZIP 30301</em>
                </div>
              </article>
              <article className="how-step">
                <div className="how-step__top">
                  <span className="how-step__num">2</span>
                  <span className="how-step__icon">
                    <Gauge size={18} aria-hidden />
                  </span>
                </div>
                <h3>Live evidence lands</h3>
                <p>
                  Bid.Cars lot detail, ended bids and similar lots, plus Carfax retail asks around your ZIP — pulled through Monid. Each row is in or out
                  for a stated reason, and every inclusion is yours to challenge.
                </p>
                <div className="how-mini how-mini--evidence">
                  <div>
                    <span className="tag tag--ask">ASK</span> 6 in-band · $21,900 median
                  </div>
                  <div>
                    <span className="tag tag--ended">ENDED</span> 5 in-band · $9,700 median
                  </div>
                  <div className="how-mini__muted">5 excluded: year, trim, miles, distance, outlier</div>
                </div>
              </article>
              <article className="how-step">
                <div className="how-step__top">
                  <span className="how-step__num">3</span>
                  <span className="how-step__icon">
                    <SlidersHorizontal size={18} aria-hidden />
                  </span>
                </div>
                <h3>Underwrite the lot</h3>
                <p>
                  Two anchors, lower wins. Recon, transport, the published Copart fee schedule and your policy margin come off in order. Exclude a wrong
                  comp and the ceiling, headroom and verdict recompute — no model call.
                </p>
                <div className="how-mini how-mini--waterfall">
                  <div><span>Ask anchor exit</span><strong>$17,125.80</strong></div>
                  <div><span>Recon · transport · fees</span><strong>−$4,800</strong></div>
                  <div><span>Target margin 28%</span><strong>−$4,795.22</strong></div>
                  <div className="is-total"><span>Walk-away ceiling</span><strong>$7,525</strong></div>
                </div>
              </article>
              <article className="how-step">
                <div className="how-step__top">
                  <span className="how-step__num">4</span>
                  <span className="how-step__icon">
                    <Lock size={18} aria-hidden />
                  </span>
                </div>
                <h3>Lock the walk-away</h3>
                <p>
                  What-if changes cannot lock. An override needs a reason and prints on the card. The server re-derives the ceiling from the sealed rows
                  and issues a phone-sized yard card with the stop rule.
                </p>
                <div className="how-mini how-mini--card">
                  <span className="how-mini__stamp">client = server ✓</span>
                  <div className="how-mini__card-row">
                    <div>
                      <em>MAX BID</em>
                      <strong>$7,525</strong>
                    </div>
                    <div>
                      <em>STOP RULE</em>
                      <span>Next bid over $7,525 is a PASS.</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Trust */}
        <section className="trust" id="trust">
          <div className="container trust__grid">
            <div className="trust__copy">
              <div className="eyebrow eyebrow--light">
                <span className="eyebrow__line" aria-hidden /> Evidence, not vibes
              </div>
              <h2>A ceiling you can show your brother.</h2>
              <p className="trust__lede">
                Every number on a BidCeiling sheet has a job and a paper trail. The interface program cannot write a price; the model composes wiring and
                screens, while live rows and deterministic functions do the arithmetic.
              </p>
              <ul className="trust-list">
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>Two anchors, lower wins.</strong>
                    <span>A policy-bounded ask exit and an ended-bid clearing exit plus your value-add edge. The basis names which one binds.</span>
                  </div>
                </li>
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>Evidence gates, not optimistic point numbers.</strong>
                    <span>Five in-band asks and three in-band ended bids are required. Otherwise the lot holds with NO CEILING and names what is missing.</span>
                  </div>
                </li>
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>ASK and ENDED BID stay distinct.</strong>
                    <span>Retail asks are labelled as asks. Ended bids are labelled ended unless sales history confirms a completed sale.</span>
                  </div>
                </li>
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>Complete, dated fee schedule.</strong>
                    <span>Tiered buyer fee, live virtual bid fee, gate, environmental and Copart’s base title fulfillment fee for the non-licensed salvage secured profile. Every line shown.</span>
                  </div>
                </li>
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>Policy first. What-if second.</strong>
                    <span>Sliders can explore, but they cannot lock. An override requires a typed reason and prints on the auction card.</span>
                  </div>
                </li>
                <li>
                  <Check size={16} aria-hidden />
                  <div>
                    <strong>Server parity and sealed rows.</strong>
                    <span>Rows are signed when pulled. Locking re-derives the ceiling on the server from those rows and refuses a mismatch.</span>
                  </div>
                </li>
              </ul>
            </div>

            <div className="trust__visual">
              <div className="basis-card">
                <div className="basis-card__head">
                  <span className="basis-card__kicker">
                    <ShieldCheck size={14} aria-hidden /> Basis · 2021 Toyota Camry SE
                  </span>
                  <span className="pill pill--ok">Policy v1</span>
                </div>
                <div className="basis-card__anchors">
                  <div className="basis-anchor basis-anchor--used">
                    <span>Ask anchor · binds</span>
                    <strong>{usdFromCents(camry.bid.askExitCents ?? 0, { precise: true })}</strong>
                    <em>6 in-band asks · $21,900 median · 15% + 8% haircuts</em>
                  </div>
                  <div className="basis-anchor">
                    <span>Clearing anchor</span>
                    <strong>{usdFromCents(camry.bid.clearingExitCents ?? 0, { precise: true })}</strong>
                    <em>5 ended bids · $9,700 median + $8,000 edge</em>
                  </div>
                </div>
                <div className="basis-card__rows">
                  <div><span>Recon reserve</span><strong>−$3,200.00</strong></div>
                  <div><span>Transport estimate</span><strong>−$425.00</strong></div>
                  <div><span>Fees at ceiling · 5 lines</span><strong>−$1,175.00</strong></div>
                  <div><span>Target margin · 28%</span><strong>−$4,795.22</strong></div>
                  <div className="is-total"><span>Walk-away ceiling</span><strong>$7,525.00</strong></div>
                </div>
                <div className="basis-card__stop">
                  <span>Stop rule</span>
                  <p>STOP — the next bid over <strong>$7,525</strong> is a PASS.</p>
                </div>
                <div className="basis-card__foot">
                  <span>Bid seen $4,200 at {formatStamp("2026-12-19T14:02:00.000Z")}</span>
                  <span>Copart non-licensed salvage · secured · live online bid</span>
                </div>
              </div>
              <div className="trust__float trust__float--whatif">
                <span className="pill pill--warn">WHAT-IF</span>
                <div>
                  <strong>Margin 28% → 35%</strong>
                  <span>Ceiling moves to $6,400. Lock disabled until you reset to policy or record an override reason.</span>
                </div>
              </div>
              <div className="trust__float trust__float--seal">
                <span className="seal-mark">
                  <ShieldCheck size={18} aria-hidden />
                </span>
                <div>
                  <strong>Rows sealed at fetch</strong>
                  <span>Lock recomputes from the sealed snapshot on the server.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="pricing" id="pricing">
          <div className="container">
            <div className="section-head section-head--center">
              <div className="eyebrow">
                <span className="eyebrow__line" aria-hidden /> Pricing
              </div>
              <h2>One avoided overbid pays for the year.</h2>
              <p>Start with the preview workspace. Move to a live data plan when you are ready to underwrite real run lists.</p>
            </div>
            <div className="pricing__grid">
              <article className="price-card">
                <div className="price-card__head">
                  <h3>Preview</h3>
                  <p>For exploring the desk and evaluating the method.</p>
                </div>
                <div className="price-card__price">
                  <strong>$0</strong>
                  <span>forever</span>
                </div>
                <ul>
                  <li><Check size={15} aria-hidden /> Sample three-lot run list</li>
                  <li><Check size={15} aria-hidden /> Full waterfall and evidence gates</li>
                  <li><Check size={15} aria-hidden /> Comp exclusion and what-if mode</li>
                  <li><Check size={15} aria-hidden /> Locked auction card (sample data)</li>
                  <li><Check size={15} aria-hidden /> Runs saved on this device</li>
                </ul>
                <Link href="/desk" className="btn btn--secondary btn--full">
                  Open the preview desk
                </Link>
              </article>

              <article className="price-card price-card--featured">
                <div className="price-card__badge">Most popular</div>
                <div className="price-card__head">
                  <h3>Shop</h3>
                  <p>For the independent rebuilder running weekly lanes.</p>
                </div>
                <div className="price-card__price">
                  <strong>$49</strong>
                  <span>per month</span>
                </div>
                <ul>
                  <li><Check size={15} aria-hidden /> Live Bid.Cars + Carfax runs via Monid</li>
                  <li><Check size={15} aria-hidden /> 30 lots a month · unlimited sheets</li>
                  <li><Check size={15} aria-hidden /> Saved policy and fee profile</li>
                  <li><Check size={15} aria-hidden /> Locked yard cards and print view</li>
                  <li><Check size={15} aria-hidden /> Full basis, provenance and audit trail</li>
                </ul>
                <Link href="/desk" className="btn btn--amber btn--full">
                  Start with live data <ArrowRight size={16} aria-hidden />
                </Link>
                <p className="price-card__fine">Billed monthly · cancel anytime · USD</p>
              </article>

              <article className="price-card">
                <div className="price-card__head">
                  <h3>Lot</h3>
                  <p>For the two-bay shop running several lanes a week.</p>
                </div>
                <div className="price-card__price">
                  <strong>$149</strong>
                  <span>per month</span>
                </div>
                <ul>
                  <li><Check size={15} aria-hidden /> 150 lots a month</li>
                  <li><Check size={15} aria-hidden /> 3 buyer seats (coming with accounts)</li>
                  <li><Check size={15} aria-hidden /> Post-sale P&amp;L and ceiling discipline</li>
                  <li><Check size={15} aria-hidden /> Editable fee profiles by yard</li>
                  <li><Check size={15} aria-hidden /> CSV / print export</li>
                </ul>
                <Link href="/about#contact" className="btn btn--secondary btn--full">
                  Talk to us
                </Link>
              </article>
            </div>
            <p className="pricing__note">
              Running an export lane or buying for resale abroad? Ask about <strong>Exporter</strong> pricing. All plans are decision-support software and do
              not place bids or guarantee auction outcomes.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="faq" id="faq">
          <div className="container faq__grid">
            <div className="faq__intro">
              <div className="eyebrow">
                <span className="eyebrow__line" aria-hidden /> Questions
              </div>
              <h2>The things a rebuilder asks first.</h2>
              <p>
                Still unsure? Read the <Link href="/docs">documentation</Link> or <Link href="/about#contact">get in touch</Link>.
              </p>
            </div>
            <div className="faq__list">
              <details open>
                <summary>Where does the data come from? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  Live runs pull lot facts, ended bids and similar lots from Bid.Cars and same-trim retail asks from Carfax through the Monid data gateway.
                  Preview runs use a bundled sample dataset and are labelled everywhere. Every live row carries its provider, endpoint, fetch time and cost.
                </p>
              </details>
              <details>
                <summary>Is the ceiling a guarantee? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  No. A ceiling is decision support built from the evidence you can see: labelled asks, ended bids, transport estimate, a dated fee schedule
                  and the policy you committed to. Recon and title risk are yours to confirm. BidCeiling never places a bid.
                </p>
              </details>
              <details>
                <summary>Why did a lot come back NO CEILING? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  Either the facts do not support a point number — water/flood damage, non-repairable title, a clean-title or IAAI lot outside the enabled
                  fee profile, missing transport — or the evidence gate is short of five in-band asks and three in-band ended bids. The card names exactly
                  what is missing.
                </p>
              </details>
              <details>
                <summary>What stops me tuning assumptions until every lot says BID? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  Committed policy can lock; What-if cannot. Changing margin, recon or a haircut enters a watermarked What-if state and disables the lock. To
                  lock different assumptions you must record an override reason, which prints on the yard card. And the lock is re-derived on the server.
                </p>
              </details>
              <details>
                <summary>Which fees are included? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  The Copart U.S. non-licensed fee schedule for standard vehicles with a non-clean (salvage) title, secured funds and a live online bid:
                  tiered buyer fee, live virtual bid fee, gate, environmental and a default title-handling allowance. Storage, yard-specific charges,
                  heavy vehicles and state title fees above the allowance are not included — confirm the final invoice with the auction.
                </p>
              </details>
              <details>
                <summary>How does OpenUI fit in? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  Each run composes a fresh interface from the BidCeiling component library in OpenUI Lang. The model writes the layout, queries, reactive
                  variables and lock wiring; it never writes a price, comp, fee or ceiling. A server audit checks every program for zero data literals
                  before it is trusted.
                </p>
              </details>
              <details>
                <summary>Does it work on my phone at the yard? <ChevronDown size={18} aria-hidden /></summary>
                <p>
                  The run sheet and underwriting board are responsive, and the locked yard card is built for a phone screen with a one-tap copy. You can also
                  print the sheet or save it as a PDF from your browser.
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="cta-band">
          <div className="container cta-band__inner">
            <div>
              <div className="eyebrow eyebrow--light">
                <span className="eyebrow__line" aria-hidden /> Before the clock starts
              </div>
              <h2>Underwrite the next run before the first bid.</h2>
              <p>Start on the sample run list, then connect live market data when you are ready.</p>
            </div>
            <div className="cta-band__actions">
              <Link href="/desk" className="btn btn--amber btn--lg">
                Open the desk <ArrowRight size={17} aria-hidden />
              </Link>
              <Link href="/docs" className="btn btn--outline-light btn--lg">
                Read the docs
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

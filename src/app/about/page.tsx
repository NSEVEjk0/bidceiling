import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "About",
  description: "Why BidCeiling exists and how we think about auction underwriting.",
};

export default function AboutPage() {
  return (
    <PageShell
      eyebrow="About"
      title="Built for the night before the auction."
      lede="BidCeiling began with a simple observation: the most expensive number in a salvage rebuild is not the hammer price. It is the number you invented in your head at midnight."
      meta="Independent product · Lagos and Atlanta time zones"
    >
      <section>
        <h2>Why we built it</h2>
        <p>
          Independent rebuilders run serious capital through Copart and IAAI lanes every week. The tools they have are either listing browsers, which show
          estimates and asks, or fee calculators, which price a bid you have already decided to make. The step in between — turning evidence and a margin
          policy into a walk-away ceiling — usually lives in a spreadsheet, a legal pad, or a brother’s intuition.
        </p>
        <p>
          That gap is where good shops lose money. An estimate field is treated like a sale. A clean-title dealer ask is treated like a comparable. A fee tier
          changes above $7,500 and the spreadsheet doesn’t. Recon drifts. Nobody can show the executor, partner or lender why the number was what it was.
        </p>
        <p>
          BidCeiling closes that gap. It is a desk for one job: produce a dated, evidence-backed ceiling per lot that a rebuilder can defend at the lane and
          after the hammer.
        </p>
      </section>

      <section>
        <h2>Principles</h2>
        <ul>
          <li>
            <strong>Evidence before eloquence.</strong> Ask comps are asks. Ended bids are ended bids. If we cannot prove a sale settled, we say so.
          </li>
          <li>
            <strong>Commit before you explore.</strong> Policy produces a lockable ceiling. What-if is for thinking out loud and cannot lock. Overrides are
            explicit and print on the card.
          </li>
          <li>
            <strong>Refuse the number.</strong> A tool that always finds a ceiling is a quote generator. BidCeiling holds a lot when the evidence gate is short.
          </li>
          <li>
            <strong>Make the machine show its work.</strong> Every ceiling prints its basis. Every program is audited for data literals. Every lock is
            recomputed on the server from sealed rows.
          </li>
          <li>
            <strong>Local-first by default.</strong> No account wall. Runs and policy live in your browser; the server does the job it is asked to do and does
            not build a profile of you.
          </li>
        </ul>
      </section>

      <section>
        <h2>How it is built</h2>
        <p>
          The interface for each run is composed in <strong>OpenUI Lang</strong> against a small, domain-specific component library: a bid sheet, lot cards, an
          underwriting board with a ceiling waterfall and comparable ledger, a reactive assumptions panel, and a locked yard card. Live market evidence routes
          through the <strong>Monid</strong> tool gateway from Bid.Cars and Carfax. The arithmetic, evidence gates, fee schedule and server parity are shared
          TypeScript running in the browser and in the server route.
        </p>
        <p>
          The full method is documented in the <Link href="/docs">docs</Link>. The code is open source under the MIT license at{" "}
          <a href="https://github.com/NSEVEjk0/bidceiling" target="_blank" rel="noreferrer noopener">
            github.com/NSEVEjk0/bidceiling
          </a>
          .
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <p>
          Support, bug reports and feature requests go through{" "}
          <a href="https://github.com/NSEVEjk0/bidceiling/issues" target="_blank" rel="noreferrer noopener">
            GitHub Issues
          </a>
          . For data licensing, export-lane pricing or partnership questions, open an issue with the <code>partnership</code> label and tell us about your shop,
          lane or volume. Security reports should follow the <Link href="/security">security notes</Link>.
        </p>
        <div className="doc-callout">
          <strong>Not affiliated.</strong> BidCeiling is an independent product. It is not endorsed by or affiliated with Copart, IAAI, Carfax, Bid.Cars or Monid.
          All trademarks belong to their respective owners.
        </div>
      </section>
    </PageShell>
  );
}

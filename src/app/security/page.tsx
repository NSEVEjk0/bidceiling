import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Security",
  description: "How BidCeiling protects keys, seals lot snapshots, audits generated interfaces and handles data.",
};

export default function SecurityPage() {
  return (
    <PageShell
      eyebrow="Security & trust"
      title="Evidence you can verify, not a black box."
      lede="BidCeiling is decision-support software for high-stakes auction buying. The security model is built around three simple rules: keys stay on the server, numbers are recomputed independently, and generated interfaces are audited before they are trusted."
      meta="Last reviewed 19 December 2026"
    >
      <section>
        <h2>Credentials and provider access</h2>
        <ul>
          <li>All provider and model keys live in server environment variables. No key is exposed to browser code or returned in an API response.</li>
          <li>Market data calls run server-side through the Monid gateway with per-call cost caps.</li>
          <li>Live runs are rate-limited per client and capped by a daily run budget so a public workspace cannot drain a data balance.</li>
          <li>Interface generation runs server-side; the browser receives only the streamed OpenUI Lang text and the final audit.</li>
        </ul>
      </section>

      <section>
        <h2>Sealed snapshots</h2>
        <p>
          When a run is built, every lot row and its comparable rows are sealed with a server-side HMAC-SHA256 signature over the canonical lot facts and raw
          provider rows. The browser may change which rows are included, the bid seen at the yard, and what-if assumptions — none of those alter the sealed raw
          prices.
        </p>
        <p>
          The lock route verifies the seal before recomputing anything. A tampered price, fabricated comp row or edited lot fact fails the integrity check and
          returns a conflict instead of a yard card. Signing secrets are configured per deployment; rotating the secret invalidates old snapshots, which must be
          rebuilt from fresh data.
        </p>
      </section>

      <section>
        <h2>Independent recomputation</h2>
        <p>
          Locking a ceiling is not a save of the browser’s number. The server:
        </p>
        <ol>
          <li>Re-verifies the snapshot seal.</li>
          <li>Recomputes evidence counts and medians from the included rows.</li>
          <li>Recomputes both anchors, the fee schedule, the ceiling solver, the actual margin, the verdict and the basis line.</li>
          <li>Refuses the lock if the server ceiling differs from the browser ceiling by more than one cent.</li>
          <li>Refuses what-if assumptions that differ from committed policy unless a typed override reason is recorded.</li>
        </ol>
        <p>The same shared math module runs in the browser and on the server, so parity is a check on the pipeline, not a second implementation.</p>
      </section>

      <section>
        <h2>Interface program audit</h2>
        <p>
          Generated OpenUI Lang programs are parsed against the exact component schema exported by the build and scanned for numeric literals outside policy
          defaults and the run meta line. A program that invents a price, fee or ceiling fails the audit. Failed programs are repaired once; if repair still
          fails, the standard deterministic layout is shown and labelled. The program, audit findings, statement count and model identity are available in
          the Program drawer.
        </p>
      </section>

      <section>
        <h2>Data handling</h2>
        <ul>
          <li>
            <strong>No accounts.</strong> Runs and policy live in your browser’s local storage. Deleting a saved run or clearing site data removes them from this
            device.
          </li>
          <li>
            <strong>Server memory.</strong> Public provider responses are cached in server memory for up to one hour to reduce cost; the cache is not a user
            database and is not durable across cold starts.
          </li>
          <li>
            <strong>Model input.</strong> The interface compiler receives the run title, lot count, cash cap, target margin, ZIP, policy defaults and a short
            note. It does not receive comparable rows, prices, fees, lot facts, VINs or lock results.
          </li>
          <li>
            <strong>Logs.</strong> Server errors may be logged without secrets or provider payloads. We do not run third-party analytics or advertising scripts
            on this site.
          </li>
          <li>
            <strong>Provider queries.</strong> Live runs send lot numbers and ZIP codes to the data gateway and its upstream providers. Preview runs make no
            external market-data calls.
          </li>
        </ul>
        <p>
          Read the full <Link href="/privacy">privacy notice</Link> for details.
        </p>
      </section>

      <section>
        <h2>Reporting a vulnerability</h2>
        <p>
          Please report security issues privately through a GitHub security advisory on the{" "}
          <a href="https://github.com/NSEVEjk0/bidceiling/security/advisories/new" target="_blank" rel="noreferrer noopener">
            BidCeiling repository
          </a>
          . Include the affected route or component, reproduction steps and impact. We aim to acknowledge reports within three business days. Please do not
          access another person’s data, run destructive tests or publicly disclose an unresolved issue.
        </p>
      </section>

      <section>
        <h2>Boundaries</h2>
        <p>
          BidCeiling is decision-support software. It does not place bids, hold auction credentials, transfer funds, guarantee auction outcomes or provide legal,
          tax or appraisal advice. It is not affiliated with Copart, IAAI, Carfax, Bid.Cars or Monid. Estimates must be checked against recon, title documents
          and the final auction invoice.
        </p>
      </section>
    </PageShell>
  );
}

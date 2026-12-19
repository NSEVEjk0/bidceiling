import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Privacy Notice",
  description: "What BidCeiling processes, where it goes, and how long it stays.",
};

export default function PrivacyPage() {
  return (
    <PageShell
      eyebrow="Legal"
      title="Privacy Notice"
      lede="BidCeiling is local-first. Your saved runs and policy stay in your browser; the server processes only what it needs to build a sheet or lock a ceiling."
      meta="Effective 19 December 2026"
    >
      <section>
        <h2>What we process</h2>
        <ul>
          <li>
            <strong>Run briefs and policy.</strong> Lot numbers or VINs, cash cap, target margin, ZIP, recon reserve, haircuts and value-add edge that you enter are
            sent to the server to build the sheet. In a live workspace they are sent to the data gateway to fetch the requested lot and comparable data.
          </li>
          <li>
            <strong>Interface generation input.</strong> The interface compiler receives the run title, lot count, cash cap, target margin, ZIP, policy defaults
            and a short note. It does not receive comparable rows, prices, fees, lot facts, VINs or lock results.
          </li>
          <li>
            <strong>Lock requests.</strong> When you lock a ceiling, the lot snapshot, inclusion choices, assumptions and client ceiling are sent to the server for
            verification and parity. The resulting yard card is returned to your browser.
          </li>
          <li>
            <strong>Local storage.</strong> Saved runs, policy and interface programs are stored in your browser’s local storage. They are not uploaded to a
            BidCeiling account database because there is no account database.
          </li>
          <li>
            <strong>Technical logs.</strong> The hosting platform may record standard request metadata (IP address, time, path, user agent) and server errors for
            security and reliability. We do not run third-party analytics, advertising pixels or session recording on this site.
          </li>
        </ul>
      </section>

      <section>
        <h2>Where data goes</h2>
        <ul>
          <li>
            <strong>Monid data gateway</strong> and its upstream providers (Bid.Cars, Carfax, and an optional sales-history source) receive the lot numbers and
            ZIP needed to answer a live query.
          </li>
          <li>
            <strong>Model provider</strong> (through OpenRouter or the configured provider) receives the short interface-generation input described above.
          </li>
          <li>
            <strong>Hosting provider</strong> serves the application and may process request logs.
          </li>
        </ul>
        <p>Preview runs do not call the market data gateway. They use a bundled sample dataset.</p>
      </section>

      <section>
        <h2>Retention</h2>
        <ul>
          <li>Public provider responses are cached in server memory for up to one hour to avoid duplicate charges, then expire or disappear on restart.</li>
          <li>Lock verification happens on the request and is not written to a user database on this deployment.</li>
          <li>Saved runs remain in your browser until you delete them or clear site data.</li>
          <li>Server error logs are retained for a short operational window by the hosting platform.</li>
        </ul>
      </section>

      <section>
        <h2>Your choices</h2>
        <p>
          Delete individual saved runs from the desk rail, or clear site data in your browser to remove all local runs and policy. You can use the preview
          workspace without connecting market data. If you believe personal data has been included in a brief, remove it before submitting; do not enter VINs or
          notes that identify people.
        </p>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          Keys are held server-side and never sent to the browser. Snapshots are sealed with an HMAC signature, and locks are recomputed on the server. See the{" "}
          <Link href="/security">security notes</Link> for the full model.
        </p>
      </section>

      <section>
        <h2>Children and changes</h2>
        <p>
          The Service is for adults aged 18 and over and is not directed at children. We may update this notice by posting a revised version with a new effective
          date. Questions can be raised through the <Link href="/about#contact">contact channel</Link>.
        </p>
      </section>
    </PageShell>
  );
}

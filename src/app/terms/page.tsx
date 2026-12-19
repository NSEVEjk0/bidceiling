import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms that govern use of the BidCeiling desk and website.",
};

export default function TermsPage() {
  return (
    <PageShell
      eyebrow="Legal"
      title="Terms of Service"
      lede="Plain-language terms for using BidCeiling. Please read them before relying on a ceiling."
      meta="Effective 19 December 2026"
    >
      <section>
        <h2>1. Agreement</h2>
        <p>
          These terms govern your access to and use of the BidCeiling website, desk and related software (the “Service”). By using the Service, you agree to these
          terms. If you use the Service on behalf of a business, you confirm you are authorised to bind that business. If you do not agree, do not use the
          Service.
        </p>
      </section>

      <section>
        <h2>2. What the Service is</h2>
        <p>
          BidCeiling is decision-support software for salvage auction buyers. It turns a run list and your stated assumptions into an indicative walk-away ceiling,
          a basis line and an auction-day card. It is not an auction platform, brokerage, appraisal, financial adviser, legal adviser or tax adviser. It does not
          place bids, hold auction credentials, move funds or guarantee any auction outcome.
        </p>
        <p>
          You are solely responsible for your bidding decisions, your inspection and recon estimates, your title and compliance checks, and confirming all fees
          with the auction. You must be at least 18 years old to use the Service.
        </p>
      </section>

      <section>
        <h2>3. Estimates, data and no warranty</h2>
        <p>
          Ceilings, margins, fees, transport figures, comparable values and basis lines are estimates derived from third-party data and the assumptions you or
          your workspace policy supply. Third-party data may be delayed, incomplete, re-filtered or wrong. The fee profile is a dated default, not an invoice.
          Ended bids are not confirmed sales unless a sales-history feed confirms them. The Service is provided “as is” and “as available”, without warranties
          of any kind, express or implied, including accuracy, fitness for a particular purpose or non-infringement, to the maximum extent permitted by law.
        </p>
      </section>

      <section>
        <h2>4. Acceptable use</h2>
        <ul>
          <li>Do not use the Service to break any law, auction rule or third-party right.</li>
          <li>Do not attempt to bypass rate limits, probe other users’ data, interfere with the Service, or use automated means to drain provider balances.</li>
          <li>Do not resell or redistribute provider data except as permitted by the relevant provider’s terms.</li>
          <li>Do not submit malicious code, scraped personal data or confidential information you are not entitled to share.</li>
        </ul>
      </section>

      <section>
        <h2>5. Availability and changes</h2>
        <p>
          Features may change, be suspended or be withdrawn. Live market data depends on third-party providers and may be unavailable or limited. Preview data is
          illustrative and is labelled as such. We may set usage limits to protect the Service and its data budget.
        </p>
      </section>

      <section>
        <h2>6. Your content and our software</h2>
        <p>
          You keep ownership of the run briefs, policy values and notes you enter. You grant us a limited licence to process them only as needed to provide the
          Service. The Service’s software, design, documentation and component library are owned by BidCeiling or its licensors; open-source components remain
          under their respective licences. Trademarks of Copart, IAAI, Carfax, Bid.Cars, Monid and others belong to their owners; BidCeiling is not affiliated
          with or endorsed by them.
        </p>
      </section>

      <section>
        <h2>7. Limitation of liability</h2>
        <p>
          To the maximum extent permitted by law, BidCeiling and its operator will not be liable for indirect, incidental, special, consequential or punitive
          damages, or for lost profits, lost bids, overpayment at auction, lost margin, vehicle loss or data loss, arising from your use of the Service. Where
          liability cannot be excluded, our total liability for any claim is limited to the greater of the amount you paid us in the three months before the
          claim or USD $100.
        </p>
      </section>

      <section>
        <h2>8. Indemnity</h2>
        <p>
          You will defend and indemnify BidCeiling and its operator against claims, losses and reasonable costs arising from your misuse of the Service, your
          violation of these terms or your violation of a third party’s rights or an auction’s rules.
        </p>
      </section>

      <section>
        <h2>9. Governing law and disputes</h2>
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria, without regard to conflict-of-law rules. Before starting formal proceedings,
          you agree to contact us through the <Link href="/about#contact">contact channel</Link> and attempt a good-faith resolution for 30 days.
        </p>
      </section>

      <section>
        <h2>10. Changes and contact</h2>
        <p>
          We may update these terms by posting a revised version with a new effective date. Continued use after the effective date means you accept the revised
          terms. Questions about these terms can be raised through the <Link href="/about#contact">contact channel</Link>. See also our{" "}
          <Link href="/privacy">privacy notice</Link>.
        </p>
      </section>
    </PageShell>
  );
}

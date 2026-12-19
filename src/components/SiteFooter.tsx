import Link from "next/link";
import { LogoMark } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <div className="site-footer__mark">
            <LogoMark size={32} />
            <span>BidCeiling</span>
          </div>
          <p>The walk-away desk for independent salvage rebuilders. A ceiling built from evidence, a policy you commit to, and fees you can see.</p>
          <p className="site-footer__small">
            Decision-support software for salvage auction buyers. Not affiliated with Copart, IAAI, Carfax or Bid.Cars. Estimates only — verify recon, title and the final auction invoice before bidding.
          </p>
        </div>
        <div className="site-footer__cols">
          <div>
            <h4>Product</h4>
            <Link href="/desk">The desk</Link>
            <Link href="/docs#ceilings">How ceilings work</Link>
            <Link href="/#pricing">Pricing</Link>
            <Link href="/security">Security</Link>
          </div>
          <div>
            <h4>Resources</h4>
            <Link href="/docs">Documentation</Link>
            <Link href="/docs#data">Data &amp; fee profile</Link>
            <Link href="/docs#program">Interface program</Link>
            <Link href="/status">System status</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link href="/about">About</Link>
            <Link href="/about#contact">Contact</Link>
            <a href="https://github.com/NSEVEjk0/bidceiling" target="_blank" rel="noreferrer noopener">
              GitHub
            </a>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
        </div>
      </div>
      <div className="site-footer__base">
        <span>© 2026 BidCeiling · Open source under the MIT license.</span>
        <span className="site-footer__base-right">
          <span className="status-dot" aria-hidden /> All systems operational
        </span>
      </div>
    </footer>
  );
}

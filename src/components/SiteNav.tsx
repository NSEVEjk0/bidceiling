import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "./Logo";

export function SiteNav() {
  return (
    <header className="site-nav">
      <div className="site-nav__inner">
        <Logo />
        <nav className="site-nav__links" aria-label="Primary">
          <Link href="/#product">Product</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/security">Security</Link>
          <Link href="/docs">Docs</Link>
        </nav>
        <div className="site-nav__actions">
          <details className="mobile-menu">
            <summary aria-label="Open menu">Menu</summary>
            <div className="mobile-menu__panel">
              <Link href="/#product">Product</Link>
              <Link href="/#how">How it works</Link>
              <Link href="/#pricing">Pricing</Link>
              <Link href="/security">Security</Link>
              <Link href="/docs">Docs</Link>
              <Link href="/desk">Open the desk</Link>
            </div>
          </details>
          <Link href="/desk" className="btn btn--ink btn--sm site-nav__cta">
            Open the desk <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}

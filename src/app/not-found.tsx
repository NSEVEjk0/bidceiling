import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <>
      <SiteNav />
      <main className="page-main">
        <div className="container not-found">
          <div className="eyebrow">
            <span className="eyebrow__line" aria-hidden /> 404
          </div>
          <h1>This lane is empty.</h1>
          <p>The page you are looking for is not on this sheet. Head back to the desk or read the documentation.</p>
          <div className="not-found__actions">
            <Link href="/desk" className="btn btn--ink btn--lg">
              Open the desk <ArrowRight size={16} aria-hidden />
            </Link>
            <Link href="/" className="btn btn--secondary btn--lg">
              <ArrowLeft size={16} aria-hidden /> Back home
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

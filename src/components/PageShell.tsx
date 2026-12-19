import type { ReactNode } from "react";
import { SiteNav } from "./SiteNav";
import { SiteFooter } from "./SiteFooter";

export function PageShell({
  eyebrow,
  title,
  lede,
  meta,
  children,
  aside,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  meta?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <>
      <SiteNav />
      <main className="page-main">
        <header className="page-hero">
          <div className="container">
            <div className="eyebrow">
              <span className="eyebrow__line" aria-hidden /> {eyebrow}
            </div>
            <h1>{title}</h1>
            {lede && <p className="page-hero__lede">{lede}</p>}
            {meta && <p className="page-hero__meta">{meta}</p>}
          </div>
        </header>
        <div className="container page-body">
          {aside ? (
            <div className="page-with-aside">
              {aside}
              <article className="prose">{children}</article>
            </div>
          ) : (
            <article className="prose">{children}</article>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

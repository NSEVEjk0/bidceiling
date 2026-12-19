import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import "./desk.css";
import "./components.css";
import "./pages.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://bidceiling.vercel.app"),
  title: {
    default: "BidCeiling — the walk-away desk for salvage auctions",
    template: "%s · BidCeiling",
  },
  description:
    "BidCeiling turns a Copart or IAAI run list into a walk-away ceiling per lot — built from live ended-bid and same-trim retail comps, complete fees, transport, recon and the policy you commit to.",
  applicationName: "BidCeiling",
  keywords: ["salvage auction", "Copart", "IAAI", "max bid", "auto rebuild", "recon", "bid sheet"],
  openGraph: {
    title: "BidCeiling — the walk-away desk for salvage auctions",
    description:
      "Paste a run list. Get a walk-away ceiling per lot built from live ended-bid and same-trim comps, complete fees and committed policy — with every number one tap from its evidence.",
    type: "website",
    siteName: "BidCeiling",
  },
  twitter: {
    card: "summary_large_image",
    title: "BidCeiling — the walk-away desk for salvage auctions",
    description: "The auction estimate is not a sold price. Build a defensible max-bid sheet before the clock starts.",
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f0e7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

import type { Cents, FeeLine } from "./types";

export const FEE_PROFILE_LABEL =
  "Copart U.S. non-licensed · salvage title · secured funds · live online bid (Dec 2026)";

export const FEE_PROFILE_SHORT = "Copart non-licensed salvage · secured · live online bid · Dec 2026";

export const FEE_PROFILE_NOTES =
  "Published U.S. non-licensed fee schedule for standard vehicles with a non-clean (salvage) title, secured funds and a live online bid. Gate and environmental fees are included. Copart’s $20 base title fulfillment fee is included by default and can be adjusted in policy. Storage, yard-specific charges, state title/mailing fees above the allowance, heavy vehicles, CrashedToys and unsecured payments are not included. Confirm the final invoice with the auction.";

export const GATE_FEE_CENTS = 9500;
export const ENV_FEE_CENTS = 1500;
export const DEFAULT_TITLE_FEE_CENTS = 2000;
export const CEILING_STEP_CENTS = 2500;

interface Band {
  upTo: Cents | null;
  feeCents: Cents;
}

const D = (dollars: number): Cents => Math.round(dollars * 100);

/** Non-clean (salvage) title, secured funds. Bands are upper bounds on the final bid. */
const BUYER_FEE_BANDS: Band[] = [
  { upTo: D(49.99), feeCents: D(25) },
  { upTo: D(99.99), feeCents: D(45) },
  { upTo: D(199.99), feeCents: D(80) },
  { upTo: D(299.99), feeCents: D(130) },
  { upTo: D(349.99), feeCents: D(137.5) },
  { upTo: D(399.99), feeCents: D(145) },
  { upTo: D(449.99), feeCents: D(175) },
  { upTo: D(499.99), feeCents: D(185) },
  { upTo: D(549.99), feeCents: D(205) },
  { upTo: D(599.99), feeCents: D(210) },
  { upTo: D(699.99), feeCents: D(240) },
  { upTo: D(799.99), feeCents: D(270) },
  { upTo: D(899.99), feeCents: D(295) },
  { upTo: D(999.99), feeCents: D(320) },
  { upTo: D(1199.99), feeCents: D(375) },
  { upTo: D(1299.99), feeCents: D(395) },
  { upTo: D(1399.99), feeCents: D(410) },
  { upTo: D(1499.99), feeCents: D(430) },
  { upTo: D(1599.99), feeCents: D(445) },
  { upTo: D(1699.99), feeCents: D(465) },
  { upTo: D(1799.99), feeCents: D(485) },
  { upTo: D(1999.99), feeCents: D(510) },
  { upTo: D(2399.99), feeCents: D(535) },
  { upTo: D(2499.99), feeCents: D(570) },
  { upTo: D(2999.99), feeCents: D(610) },
  { upTo: D(3499.99), feeCents: D(655) },
  { upTo: D(3999.99), feeCents: D(705) },
  { upTo: D(4499.99), feeCents: D(725) },
  { upTo: D(4999.99), feeCents: D(750) },
  { upTo: D(5499.99), feeCents: D(775) },
  { upTo: D(5999.99), feeCents: D(800) },
  { upTo: D(6499.99), feeCents: D(825) },
  { upTo: D(6999.99), feeCents: D(845) },
  { upTo: D(7499.99), feeCents: D(880) },
  { upTo: D(7999.99), feeCents: D(900) },
  { upTo: D(8499.99), feeCents: D(925) },
  { upTo: D(8999.99), feeCents: D(945) },
  { upTo: D(9999.99), feeCents: D(945) },
  { upTo: D(10999.99), feeCents: D(1000) },
  { upTo: D(12499.99), feeCents: D(1000) },
  { upTo: D(14999.99), feeCents: D(1000) },
  { upTo: null, feeCents: -1 }, // 7.5% above $15,000, secured
];

/** Virtual bid fee for a live online bid on a non-clean title. */
const VIRTUAL_LIVE_BANDS: Band[] = [
  { upTo: D(99.99), feeCents: 0 },
  { upTo: D(499.99), feeCents: D(50) },
  { upTo: D(999.99), feeCents: D(65) },
  { upTo: D(1499.99), feeCents: D(85) },
  { upTo: D(1999.99), feeCents: D(95) },
  { upTo: D(3999.99), feeCents: D(110) },
  { upTo: D(5999.99), feeCents: D(125) },
  { upTo: D(7999.99), feeCents: D(145) },
  { upTo: null, feeCents: D(160) },
];

const PERCENT_ABOVE = D(15000);
const SECURED_PERCENT_BPS = 750; // 7.5%

function bandFee(bidCents: Cents, bands: Band[]): Cents {
  const bid = Math.max(0, Math.round(bidCents));
  for (const band of bands) {
    if (band.upTo === null) return bid;
    if (bid <= band.upTo) return band.feeCents;
  }
  return bid;
}

export function buyerFeeCents(bidCents: Cents): Cents {
  const bid = Math.max(0, Math.round(bidCents));
  for (const band of BUYER_FEE_BANDS) {
    if (band.upTo === null) {
      // Above $15,000: 7.5% of the final bid, rounded to the nearest cent.
      return Math.round((bid * SECURED_PERCENT_BPS) / 10000);
    }
    if (bid <= band.upTo) return band.feeCents;
  }
  return Math.round((bid * SECURED_PERCENT_BPS) / 10000);
}

export function virtualBidFeeCents(bidCents: Cents): Cents {
  const bid = Math.max(0, Math.round(bidCents));
  for (const band of VIRTUAL_LIVE_BANDS) {
    if (band.upTo === null) return band.feeCents;
    if (bid <= band.upTo) return band.feeCents;
  }
  return D(160);
}

export interface FeeBreakdown {
  totalCents: Cents;
  lines: FeeLine[];
}

export function feesAt(bidCents: Cents, titleFeeCents: Cents = DEFAULT_TITLE_FEE_CENTS): FeeBreakdown {
  const bid = Math.max(0, Math.round(bidCents));
  const buyer = buyerFeeCents(bid);
  const virtualBid = virtualBidFeeCents(bid);
  const title = Math.max(0, Math.round(titleFeeCents));
  const lines: FeeLine[] = [
    {
      label: "Buyer fee",
      amountCents: buyer,
      note: bid >= PERCENT_ABOVE ? "7.5% of final bid (secured, over $15,000)" : "Tiered by final bid",
    },
    {
      label: "Virtual bid (live)",
      amountCents: virtualBid,
      note: "Non-clean title, live online bid",
    },
    { label: "Gate fee", amountCents: GATE_FEE_CENTS, note: "Assessed on all Copart purchases" },
    { label: "Environmental fee", amountCents: ENV_FEE_CENTS },
    { label: "Title fulfillment", amountCents: title, note: "Copart base fee; state fees vary" },
  ];
  const totalCents = lines.reduce((sum, line) => sum + line.amountCents, 0);
  return { totalCents, lines };
}

/** Fee schedule disclosure rows for the product docs and the fee profile drawer. */
export function feeScheduleDisclosure(): { label: string; detail: string }[] {
  return [
    { label: "Buyer fee", detail: "Tiered flat fee by final bid for a non-clean title with secured funds; 7.5% above $15,000." },
    { label: "Virtual bid (live)", detail: "$0–$160 by high bid for a live online bid on a non-clean title." },
    { label: "Gate fee", detail: "$95 on all Copart standard vehicle purchases." },
    { label: "Environmental fee", detail: "$15 per item sold." },
    { label: "Title fulfillment", detail: "Copart base $20 title fulfillment fee included by default; adjust for your state and title type." },
    { label: "Not included", detail: "Storage, late payment, relist, yard-specific charges, state title/mailing above the allowance, heavy vehicles, CrashedToys, unsecured payments." },
  ];
}

export function testBands() {
  return { buyer: BUYER_FEE_BANDS, virtual: VIRTUAL_LIVE_BANDS };
}

import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, assertFeeMonotonic, computeRunTotals, effectiveFromPolicy, evaluateLot, solveCeiling, POLICY_BOUNDS } from "@/lib/bid-math";
import { CEILING_STEP_CENTS, buyerFeeCents, feesAt, virtualBidFeeCents } from "@/lib/fees";
import { selectComps, setCompIncluded, toggleComp } from "@/lib/comp-selection";
import { PREVIEW_BY_ID } from "@/lib/preview-data";
import { buildLotView } from "@/lib/run-service";
import type { LotView } from "@/lib/types";

function previewView(id: string): LotView {
  const f = PREVIEW_BY_ID[id];
  return buildLotView(f, DEFAULT_POLICY);
}

describe("Copart non-licensed salvage fee schedule", () => {
  it("matches the published tier boundaries", () => {
    expect(buyerFeeCents(0)).toBe(2500);
    expect(buyerFeeCents(4999)).toBe(2500);
    expect(buyerFeeCents(5000)).toBe(4500);
    expect(buyerFeeCents(229999)).toBe(53500);
    expect(buyerFeeCents(240000)).toBe(57000);
    expect(buyerFeeCents(749999)).toBe(88000);
    expect(buyerFeeCents(750000)).toBe(90000);
    expect(buyerFeeCents(799999)).toBe(90000);
    expect(buyerFeeCents(800000)).toBe(92500);
    expect(buyerFeeCents(400000)).toBe(72500);
    expect(buyerFeeCents(449999)).toBe(72500);
    expect(buyerFeeCents(450000)).toBe(75000);
    expect(buyerFeeCents(850000)).toBe(94500);
    expect(buyerFeeCents(899999)).toBe(94500);
    expect(buyerFeeCents(900000)).toBe(94500);
    expect(buyerFeeCents(1499999)).toBe(100000);
    expect(buyerFeeCents(1500000)).toBe(112500);
    expect(virtualBidFeeCents(9999)).toBe(0);
    expect(virtualBidFeeCents(10000)).toBe(5000);
    expect(virtualBidFeeCents(600000)).toBe(14500);
    expect(virtualBidFeeCents(800000)).toBe(16000);
  });

  it("prices the worked ceiling fixture at $7,525", () => {
    const fees = feesAt(752500);
    expect(fees.lines.map((l) => l.amountCents)).toEqual([90000, 14500, 9500, 1500, 2000]);
    expect(fees.totalCents).toBe(117500);
  });

  it("handles bids above $15,000 at 7.5% secured", () => {
    const fees = feesAt(1600000);
    expect(fees.lines[0].amountCents).toBe(120000);
    expect(fees.totalCents).toBe(120000 + 16000 + 9500 + 1500 + 2000);
  });

  it("has a monotone fee schedule", () => {
    expect(() => assertFeeMonotonic(2500000)).not.toThrow();
  });
});

describe("ceiling solver", () => {
  it("finds the maximal $25 step for the Camry fixture", () => {
    const solved = solveCeiling(1712580, 320000, 42500, 28, 2000);
    expect(solved).not.toBeNull();
    expect(solved!.ceilingCents).toBe(752500);
    const atCeiling = feesAt(752500).totalCents;
    const atNext = feesAt(752500 + CEILING_STEP_CENTS).totalCents;
    expect(752500 + atCeiling + 320000 + 42500).toBeLessThanOrEqual(1712580 - Math.round(1712580 * 0.28));
    expect(752500 + CEILING_STEP_CENTS + atNext + 320000 + 42500).toBeGreaterThan(1712580 - Math.round(1712580 * 0.28));
  });

  it("returns null when no positive bid can clear costs and margin", () => {
    expect(solveCeiling(100000, 90000, 20000, 30, 2000)).toBeNull();
    expect(solveCeiling(-1000, 0, 0, 28, 2000)).toBeNull();
  });

  it("is feasible and maximal across a deterministic grid", () => {
    let seed = 0x51f15e;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 800; i += 1) {
      const exit = Math.round(400000 + rand() * 7000000);
      const recon = Math.round(rand() * 800000);
      const trucking = Math.round(rand() * 120000);
      const marginPct = Math.round(5 + rand() * 50);
      const solved = solveCeiling(exit, recon, trucking, marginPct, 2000);
      if (!solved) {
        expect(exit - Math.round((exit * marginPct) / 100) - recon - trucking).toBeLessThan(15000);
        continue;
      }
      const target = exit - Math.round((exit * marginPct) / 100);
      const budget = target - recon - trucking;
      const fees = feesAt(solved.ceilingCents);
      const total = solved.ceilingCents + fees.totalCents;
      expect(total).toBeLessThanOrEqual(budget);
      expect(total).toBeGreaterThanOrEqual(budget - 15000);
      expect(solved.fees.lines.reduce((s, l) => s + l.amountCents, 0)).toBe(solved.fees.totalCents);
      const next = solved.ceilingCents + CEILING_STEP_CENTS;
      const nextFees = feesAt(next);
      expect(next + nextFees.totalCents).toBeGreaterThan(budget);
    }
  });
});

describe("preview estate — verified numbers", () => {
  it("Camry: ask anchor binds, ceiling $7,525, BID", () => {
    const view = previewView("84123456");
    const bid = evaluateLot(view, {
      marginPct: DEFAULT_POLICY.marginPct,
      reconDollars: DEFAULT_POLICY.reconDollars,
      titleHaircutPct: DEFAULT_POLICY.titleHaircutPct,
      negHaircutPct: DEFAULT_POLICY.negHaircutPct,
    });
    expect(view.evidence.askIncludedCount).toBe(6);
    expect(view.evidence.askExcludedCount).toBe(5);
    expect(view.evidence.askMedianCents).toBe(2190000);
    expect(view.evidence.endedIncludedCount).toBe(5);
    expect(view.evidence.endedMedianCents).toBe(970000);
    expect(bid.askExitCents).toBe(1712580);
    expect(bid.clearingExitCents).toBe(1770000);
    expect(bid.anchorUsed).toBe("ask");
    expect(bid.ceilingCents).toBe(752500);
    expect(bid.verdict).toBe("BID");
    expect(bid.headroomCents).toBe(332500);
    expect(bid.gatePassed).toBe(true);
    expect(bid.feesAtCeilingCents).toBe(117500);
    expect(bid.basisLine).toContain("Ask anchor");
    expect(bid.basisLine).toContain("Clearing anchor");
    expect(bid.basisLine).toContain("bid seen");
  });

  it("Civic: default BID at $6,100; excluding the high ask flips to PASS at $5,975", () => {
    const view = previewView("84900211");
    const opts = {
      marginPct: DEFAULT_POLICY.marginPct,
      reconDollars: DEFAULT_POLICY.reconDollars,
      titleHaircutPct: DEFAULT_POLICY.titleHaircutPct,
      negHaircutPct: DEFAULT_POLICY.negHaircutPct,
    };
    const before = evaluateLot(view, opts);
    expect(view.evidence.askMedianCents).toBe(1910000);
    expect(before.ceilingCents).toBe(610000);
    expect(before.verdict).toBe("BID");
    expect(before.headroomCents).toBe(10000);

    // Find the 21,800 ask and exclude it.
    const high = view.evidence.asks.find((a) => a.priceCents === 2180000)!;
    const toggled = toggleComp(view.evidence, "ask", high.id);
    const nextEvidence = setCompIncluded(view.evidence, "ask", high.id, false);
    const nextView: LotView = { ...view, evidence: nextEvidence };
    const after = evaluateLot(nextView, opts);
    expect(nextEvidence.askIncludedCount).toBe(5);
    expect(nextEvidence.askMedianCents).toBe(1890000);
    expect(after.ceilingCents).toBe(597500);
    expect(after.verdict).toBe("PASS");
    expect(after.headroomCents).toBe(-2500);
    expect(toggled.asks.find((a) => a.id === high.id)?.included).toBe(false);
  });

  it("RAV4 flood lot: NO CEILING, no point number", () => {
    const view = previewView("85541007");
    const bid = evaluateLot(view, {
      marginPct: DEFAULT_POLICY.marginPct,
      reconDollars: DEFAULT_POLICY.reconDollars,
      titleHaircutPct: DEFAULT_POLICY.titleHaircutPct,
      negHaircutPct: DEFAULT_POLICY.negHaircutPct,
    });
    expect(bid.verdict).toBe("NO CEILING");
    expect(bid.ceilingCents).toBeNull();
    expect(bid.verdictReason.toLowerCase()).toContain("water");
    expect(bid.gatePassed).toBe(false);
  });

  it("computes run totals against the cash cap", () => {
    const views = ["84123456", "84900211", "85541007"].map(previewView);
    const totals = computeRunTotals(views, effectiveFromPolicy(DEFAULT_POLICY));
    expect(totals.lotCount).toBe(3);
    expect(totals.bidCount).toBe(2);
    expect(totals.noCeilingCount).toBe(1);
    expect(totals.ceilingTotalCents).toBe(752500 + 610000);
    expect(totals.overCapCents).toBe(0);
    expect(totals.flaggedCount).toBeGreaterThanOrEqual(1);
  });

  it("returns CHECK, not a point ceiling, when evidence is thin", () => {
    const view = previewView("84900211");
    const thinEvidence = setCompIncluded(
      setCompIncluded(
        setCompIncluded(view.evidence, "ask", view.evidence.asks.find((a) => a.included)!.id, false),
        "ask",
        view.evidence.asks.filter((a) => a.included)[1].id,
        false,
      ),
      "ended",
      view.evidence.ended.find((e) => e.included)!.id,
      false,
    );
    const thinView: LotView = { ...view, evidence: thinEvidence };
    const bid = evaluateLot(thinView, {
      marginPct: 28,
      reconDollars: 3200,
      titleHaircutPct: 15,
      negHaircutPct: 8,
    });
    expect(bid.ceilingCents).toBeNull();
    expect(bid.verdict).toBe("CHECK");
    expect(bid.missingEvidence.length).toBeGreaterThan(0);
  });

  it("clamps policy inputs", () => {
    const view = previewView("84123456");
    const bid = evaluateLot(view, { marginPct: 999, reconDollars: -50, titleHaircutPct: 999, negHaircutPct: -2 });
    expect(bid.reconCents).toBe(0);
    expect(POLICY_BOUNDS.marginPct.max).toBe(60);
  });

  it("does not leak excluded comps into medians", () => {
    const view = previewView("84123456");
    const excluded = view.evidence.asks.filter((a) => !a.included);
    expect(excluded.length).toBeGreaterThan(0);
    const recomputed = selectComps(view, [], []);
    expect(recomputed.askIncludedCount).toBe(0);
  });
});

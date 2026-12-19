import { CEILING_STEP_CENTS, DEFAULT_TITLE_FEE_CENTS, FEE_PROFILE_SHORT, feesAt, testBands } from "./fees";
import { damageClass, recomputeEvidence } from "./comp-selection";
import { formatStamp, usdFromCents } from "./format";
import type {
  BidNumbers,
  Cents,
  EffectivePolicy,
  EvidenceBundle,
  FeeLine,
  LotView,
  Policy,
  RunTotals,
  Verdict,
} from "./types";

export const DEFAULT_POLICY: Policy = {
  marginPct: 28,
  reconDollars: 3200,
  titleHaircutPct: 15,
  negHaircutPct: 8,
  edgeDollars: 8000,
  cashCapDollars: 18000,
  zip: "30301",
  titleFeeDollars: 20,
  minEndedBids: 3,
  minAsks: 5,
  profile: "copart-nonlicensed-salvage-secured-live",
  version: 1,
  updatedAt: "2026-12-19T14:02:00.000Z",
};

export const POLICY_BOUNDS = {
  marginPct: { min: 5, max: 60 },
  reconDollars: { min: 0, max: 30000 },
  titleHaircutPct: { min: 0, max: 40 },
  negHaircutPct: { min: 0, max: 25 },
  edgeDollars: { min: 0, max: 30000 },
  cashCapDollars: { min: 0, max: 500000 },
  titleFeeDollars: { min: 0, max: 500 },
};

export interface EvaluateOptions {
  cashCapDollars?: number;
  marginPct: number;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
  bidSeenCents?: Cents | null;
  whatIf?: boolean;
  edgeDollars?: number;
  titleFeeDollars?: number;
  minEndedBids?: number;
  minAsks?: number;
  policyVersion?: number;
}

export function effectiveFromPolicy(policy: Policy): EffectivePolicy {
  return {
    cashCapDollars: policy.cashCapDollars,
    marginPct: policy.marginPct,
    reconDollars: policy.reconDollars,
    titleHaircutPct: policy.titleHaircutPct,
    negHaircutPct: policy.negHaircutPct,
    edgeDollars: policy.edgeDollars,
    titleFeeDollars: policy.titleFeeDollars,
    minEndedBids: policy.minEndedBids,
    minAsks: policy.minAsks,
    version: policy.version,
  };
}

export function evaluateOptionsFromPolicy(policy: EffectivePolicy): EvaluateOptions {
  return {
    cashCapDollars: policy.cashCapDollars,
    marginPct: policy.marginPct,
    reconDollars: policy.reconDollars,
    titleHaircutPct: policy.titleHaircutPct,
    negHaircutPct: policy.negHaircutPct,
    edgeDollars: policy.edgeDollars,
    titleFeeDollars: policy.titleFeeDollars,
    minEndedBids: policy.minEndedBids,
    minAsks: policy.minAsks,
    policyVersion: policy.version,
  };
}

export interface CeilingSolution {
  ceilingCents: Cents;
  fees: { totalCents: Cents; lines: FeeLine[] };
  budgetCents: Cents;
  targetMarginCents: Cents;
  actualMarginCents: Cents;
}

/**
 * Solve for the largest $25-step bid at which:
 *   exitUsed - (bid + feesAt(bid) + recon + trucking) >= target margin.
 * Fees are monotone non-decreasing in the bid, so binary search on the step index
 * returns the maximal feasible bid. Returns null if no positive grid bid works.
 */
export function solveCeiling(
  exitUsedCents: Cents,
  reconCents: Cents,
  truckingCents: Cents,
  marginPct: number,
  titleFeeCents: Cents = DEFAULT_TITLE_FEE_CENTS,
): CeilingSolution | null {
  const exit = Math.max(0, Math.round(exitUsedCents));
  const targetMarginCents = Math.round((exit * marginPct) / 100);
  const budgetCents = exit - targetMarginCents - Math.round(reconCents) - Math.round(truckingCents);

  const at = (bid: Cents) => {
    const fees = feesAt(bid, titleFeeCents);
    return { fees, ok: bid + fees.totalCents <= budgetCents };
  };

  if (budgetCents <= 0) return null;
  const zero = at(0);
  if (!zero.ok) return null;

  let lo = 0;
  let hi = Math.floor(budgetCents / CEILING_STEP_CENTS);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = mid * CEILING_STEP_CENTS;
    if (at(candidate).ok) lo = mid;
    else hi = mid - 1;
  }
  const ceilingCents = lo * CEILING_STEP_CENTS;
  const final = at(ceilingCents);
  const actualMarginCents = exit - (ceilingCents + final.fees.totalCents + Math.round(reconCents) + Math.round(truckingCents));
  return {
    ceilingCents,
    fees: final.fees,
    budgetCents,
    targetMarginCents,
    actualMarginCents,
  };
}

function isWater(lot: LotView): boolean {
  return (
    lot.flags.some((f) => /WATER|FLOOD/i.test(f)) ||
    damageClass(lot.damage) === "WATER" ||
    damageClass(lot.secondaryDamage) === "WATER"
  );
}

function titleProblem(lot: LotView): string | null {
  const brand = `${lot.titleBrand} ${lot.titleClass}`.toUpperCase();
  if (lot.titleClass === "non-repairable" || /NON-REPAIRABLE|NONREPAIRABLE|JUNK|PARTS ONLY|PARTS-ONLY|SCRAP/.test(brand)) {
    return "Non-repairable / parts-only title";
  }
  const looksClean = lot.titleClass === "clean" || (/\bCLEAN\b/.test(brand) && !/NON[- ]?CLEAN|SALVAGE|REBUILT|FLOOD/.test(brand));
  if (looksClean) {
    return "Clean-title fee profile is not enabled for this workspace";
  }
  if (lot.titleClass === "unknown" || !lot.titleBrand) {
    return "Title type is unknown";
  }
  return null;
}

function auctionProblem(lot: LotView): string | null {
  if (lot.auction && !/copart/i.test(lot.auction)) {
    return `${lot.auction} fee profile is not enabled — this workspace uses the Copart non-licensed salvage profile`;
  }
  if (lot.flags.some((f) => /HEAVY|CRASHEDTOYS/i.test(f))) {
    return "Heavy-vehicle / CrashedToys fee profile is not enabled";
  }
  return null;
}

function coreFactsProblem(lot: LotView): string | null {
  if (lot.dataStatus === "error") return lot.dataError || "Lot data could not be loaded";
  if (!lot.year || !lot.make || !lot.model || lot.odometer == null || !lot.damage || !lot.titleBrand || !lot.location) {
    return "Lot facts are incomplete";
  }
  if (lot.truckingCents == null) return "Transport estimate is missing";
  return null;
}

function buildBasis(
  lot: LotView,
  opts: Required<Pick<EvaluateOptions, "marginPct" | "reconDollars" | "titleHaircutPct" | "negHaircutPct" | "edgeDollars" | "titleFeeDollars" | "minEndedBids" | "minAsks" | "policyVersion">>,
  askExit: Cents | null,
  clearingExit: Cents | null,
  anchorUsed: "ask" | "clearing" | "none",
  bidSeen: Cents,
  gateReason: string,
): { basisLine: string; basisDetail: string } {
  const askPart =
    askExit != null
      ? `Ask anchor ${usdFromCents(askExit, { precise: true })} (${lot.evidence.askIncludedCount} asks · ${usdFromCents(lot.evidence.askMedianCents ?? 0)} median)`
      : `Ask anchor unavailable (${lot.evidence.askIncludedCount} in-band asks)`;
  const endPart =
    clearingExit != null
      ? `Clearing anchor ${usdFromCents(clearingExit, { precise: true })} (${lot.evidence.endedIncludedCount} ended · ${usdFromCents(lot.evidence.endedMedianCents ?? 0)} median + ${usdFromCents(Math.round(opts.edgeDollars * 100))} edge)`
      : `Clearing anchor unavailable (${lot.evidence.endedIncludedCount} in-band ended bids)`;
  const bindPart =
    anchorUsed === "ask"
      ? "Ask anchor binds"
      : anchorUsed === "clearing"
        ? "Clearing anchor binds"
        : gateReason || "No point ceiling";
  const bidStamp = formatStamp(lot.bidSeenAt);
  const basisLine = `${askPart} · ${endPart} · ${bindPart} · ${FEE_PROFILE_SHORT} · Policy v${opts.policyVersion} · bid seen ${usdFromCents(bidSeen)} at ${bidStamp}`;
  const basisDetail = [
    basisLine,
    `Policy: ${opts.marginPct}% target margin · ${usdFromCents(Math.round(opts.reconDollars * 100))} recon reserve · ${opts.titleHaircutPct}% title haircut · ${opts.negHaircutPct}% negotiation haircut · ${usdFromCents(Math.round(opts.edgeDollars * 100))} value-add edge · ${usdFromCents(Math.round(opts.titleFeeDollars * 100))} title fulfillment`,
    `Evidence gates: ≥${opts.minAsks} in-band asks and ≥${opts.minEndedBids} in-band ended bids. Excluded rows stay visible and counted.`,
    `Estimates only. Confirm recon, title and the final auction invoice before bidding.`,
  ].join("\n");
  return { basisLine, basisDetail };
}

export function evaluateLot(lot: LotView, opts: EvaluateOptions): BidNumbers {
  const evidence: EvidenceBundle = recomputeEvidence(lot.evidence);
  const bidSeenCents = Math.max(0, Math.round(opts.bidSeenCents ?? lot.bidSeenOverrideCents ?? lot.currentBidCents));
  const marginPct = Math.min(POLICY_BOUNDS.marginPct.max, Math.max(POLICY_BOUNDS.marginPct.min, opts.marginPct));
  const reconCents = Math.round(Math.max(0, opts.reconDollars) * 100);
  const titleHaircutPct = Math.min(POLICY_BOUNDS.titleHaircutPct.max, Math.max(0, opts.titleHaircutPct));
  const negHaircutPct = Math.min(POLICY_BOUNDS.negHaircutPct.max, Math.max(0, opts.negHaircutPct));
  const edgeDollars = opts.edgeDollars ?? lot.policyEdgeCents / 100;
  const edgeCents = Math.round(Math.max(0, edgeDollars) * 100);
  const titleFeeCents = Math.round(Math.max(0, opts.titleFeeDollars ?? lot.policyTitleFeeCents / 100) * 100);
  const minAsk = opts.minAsks ?? lot.policyMinAsks ?? DEFAULT_POLICY.minAsks;
  const minEnded = opts.minEndedBids ?? lot.policyMinEndedBids ?? DEFAULT_POLICY.minEndedBids;
  const policyVersion = opts.policyVersion ?? lot.policyVersion ?? 1;

  const askExitCents =
    evidence.askMedianCents != null
      ? Math.round(evidence.askMedianCents * (1 - titleHaircutPct / 100) * (1 - negHaircutPct / 100))
      : null;
  const clearingExitCents = evidence.endedMedianCents != null ? evidence.endedMedianCents + edgeCents : null;

  const flags: string[] = [...(lot.flags ?? [])];
  const missingEvidence: string[] = [];
  let hardFail: string | null = null;
  let hardFlag = "";

  const factsProblem = coreFactsProblem(lot);
  if (factsProblem) {
    hardFail = factsProblem;
    hardFlag = "FACTS INCOMPLETE";
  }
  const titleIssue = titleProblem(lot);
  if (!hardFail && titleIssue) {
    hardFail = titleIssue;
    hardFlag = "TITLE PROFILE";
  }
  const auctionIssue = auctionProblem(lot);
  if (!hardFail && auctionIssue) {
    hardFail = auctionIssue;
    hardFlag = "FEE PROFILE";
  }
  if (!hardFail && isWater(lot)) {
    hardFail = "Water/flood damage — confirm recon before bidding";
    hardFlag = "WATER";
  }
  if (isWater(lot) && !flags.some((f) => /water|flood/i.test(f))) flags.push("WATER");
  if (hardFlag && !flags.some((f) => f.toUpperCase() === hardFlag)) flags.push(hardFlag);

  if (evidence.askIncludedCount < minAsk) {
    missingEvidence.push(`${minAsk - evidence.askIncludedCount} more in-band ask${minAsk - evidence.askIncludedCount === 1 ? "" : "s"} (have ${evidence.askIncludedCount}/${minAsk})`);
  }
  if (evidence.endedIncludedCount < minEnded) {
    missingEvidence.push(`${minEnded - evidence.endedIncludedCount} more in-band ended bid${minEnded - evidence.endedIncludedCount === 1 ? "" : "s"} (have ${evidence.endedIncludedCount}/${minEnded})`);
  }

  const gatePassed = !hardFail && askExitCents != null && clearingExitCents != null && missingEvidence.length === 0;
  const exitUsedCents = askExitCents != null && clearingExitCents != null ? Math.min(askExitCents, clearingExitCents) : null;
  const anchorUsed: "ask" | "clearing" | "none" =
    askExitCents != null && clearingExitCents != null
      ? askExitCents <= clearingExitCents
        ? "ask"
        : "clearing"
      : "none";

  let ceilingCents: Cents | null = null;
  let feeLines: FeeLine[] = [];
  let feesAtCeilingCents: Cents | null = null;
  let targetMarginCents: Cents | null = exitUsedCents != null ? Math.round((exitUsedCents * marginPct) / 100) : null;
  let actualMarginCents: Cents | null = null;
  let verdict: Verdict = "CHECK";
  let verdictReason = "";
  let headroomCents: Cents | null = null;

  if (hardFail) {
    verdict = "NO CEILING";
    verdictReason = hardFail;
  } else if (!gatePassed) {
    verdict = "CHECK";
    verdictReason = `Thin evidence — ${missingEvidence.join("; ")}`;
    if (!flags.includes("THIN EVIDENCE")) flags.push("THIN EVIDENCE");
  } else if (exitUsedCents == null) {
    verdict = "CHECK";
    verdictReason = "No exit anchor available";
  } else {
    const solved = solveCeiling(exitUsedCents, reconCents, lot.truckingCents ?? 0, marginPct, titleFeeCents);
    if (!solved) {
      verdict = "NO CEILING";
      verdictReason = "No positive ceiling at this policy";
      flags.push("NO POSITIVE CEILING");
    } else {
      ceilingCents = solved.ceilingCents;
      feeLines = solved.fees.lines;
      feesAtCeilingCents = solved.fees.totalCents;
      targetMarginCents = solved.targetMarginCents;
      actualMarginCents = solved.actualMarginCents;
      headroomCents = ceilingCents - bidSeenCents;
      if (bidSeenCents > ceilingCents) {
        verdict = "PASS";
        verdictReason = `Bid seen is ${usdFromCents(bidSeenCents - ceilingCents)} above the ceiling`;
      } else {
        verdict = "BID";
        verdictReason = `Ceiling clears bid seen by ${usdFromCents(ceilingCents - bidSeenCents)}`;
      }
    }
  }

  if (ceilingCents == null) headroomCents = null;

  const optsResolved = {
    marginPct,
    reconDollars: opts.reconDollars,
    titleHaircutPct,
    negHaircutPct,
    edgeDollars,
    titleFeeDollars: titleFeeCents / 100,
    minEndedBids: minEnded,
    minAsks: minAsk,
    policyVersion,
  };
  const { basisLine, basisDetail } = buildBasis(lot, optsResolved, askExitCents, clearingExitCents, anchorUsed, bidSeenCents, verdictReason);

  return {
    ceilingCents,
    verdict,
    verdictReason,
    headroomCents,
    askExitCents,
    clearingExitCents,
    exitUsedCents,
    anchorUsed,
    askMedianCents: evidence.askMedianCents,
    endedMedianCents: evidence.endedMedianCents,
    feesAtCeilingCents,
    feeLines,
    targetMarginCents,
    actualMarginCents,
    reconCents,
    truckingCents: lot.truckingCents,
    bidSeenCents,
    basisLine,
    basisDetail,
    gatePassed,
    missingEvidence,
    flags: Array.from(new Set(flags)),
    whatIf: !!opts.whatIf,
    policyVersion,
    askIncludedCount: evidence.askIncludedCount,
    endedIncludedCount: evidence.endedIncludedCount,
    askExcludedCount: evidence.askExcludedCount,
    endedExcludedCount: evidence.endedExcludedCount,
  };
}

export function evaluateLotWithPolicy(lot: LotView, policy: EffectivePolicy, overrides: Partial<EvaluateOptions> = {}): BidNumbers {
  return evaluateLot(lot, { ...evaluateOptionsFromPolicy(policy), ...overrides });
}

export function computeRunTotals(lots: LotView[], policy: EffectivePolicy, overrides: Partial<EvaluateOptions> = {}): RunTotals {
  const rows = lots.map((lot) => evaluateLotWithPolicy(lot, policy, overrides));
  let ceilTotal = 0;
  let headTotal = 0;
  let bidCount = 0;
  let passCount = 0;
  let checkCount = 0;
  let noCeilingCount = 0;
  let flaggedCount = 0;
  for (const row of rows) {
    if (row.ceilingCents != null) ceilTotal += row.ceilingCents;
    if (row.headroomCents != null) headTotal += row.headroomCents;
    if (row.verdict === "BID") bidCount += 1;
    else if (row.verdict === "PASS") passCount += 1;
    else if (row.verdict === "CHECK") checkCount += 1;
    else if (row.verdict === "NO CEILING") noCeilingCount += 1;
    if (row.flags.length) flaggedCount += 1;
  }
  const cashCapCents = Math.round(policy.cashCapDollars * 100);
  return {
    lotCount: lots.length,
    bidCount,
    passCount,
    checkCount,
    noCeilingCount,
    ceilingTotalCents: ceilTotal,
    headroomTotalCents: headTotal,
    cashCapCents,
    overCapCents: Math.max(0, ceilTotal - cashCapCents),
    flaggedCount,
    lockedCount: 0,
  };
}

/** Self-check for the property tests: the fee schedule should be monotone non-decreasing. */
export function assertFeeMonotonic(maxBidCents = 2500000): void {
  let previous = -1;
  for (let bid = 0; bid <= maxBidCents; bid += CEILING_STEP_CENTS) {
    const total = feesAt(bid, DEFAULT_TITLE_FEE_CENTS).totalCents;
    if (total < previous) {
      throw new Error(`Fee schedule decreased at bid ${bid}: ${previous} -> ${total}`);
    }
    previous = total;
  }
  const { buyer, virtual } = testBands();
  if (!buyer.length || !virtual.length) throw new Error("Missing fee bands");
}

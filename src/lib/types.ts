export type Cents = number;

export type DataSource = "live" | "preview";

export type Verdict = "BID" | "PASS" | "CHECK" | "NO CEILING" | "PULLING";

export type FeeProfileId = "copart-nonlicensed-salvage-secured-live";

export interface Policy {
  marginPct: number;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
  edgeDollars: number;
  cashCapDollars: number;
  zip: string;
  titleFeeDollars: number;
  minEndedBids: number;
  minAsks: number;
  profile: FeeProfileId;
  version: number;
  updatedAt: string;
}

export interface BriefInput {
  text: string;
  policy: Policy;
}

export interface ParsedBrief {
  title: string;
  lotRefs: string[];
  zip: string;
  cashCapDollars: number;
  marginPct: number;
  reconDollars: number;
  notes: string[];
}

export interface LotFacts {
  lotId: string;
  vehicle: string;
  year: number | null;
  make: string;
  model: string;
  trim: string;
  vin: string;
  damage: string;
  secondaryDamage: string;
  titleBrand: string;
  titleClass: "non-clean" | "clean" | "unknown" | "non-repairable";
  runDrive: string;
  odometer: number | null;
  location: string;
  state: string;
  currentBidCents: Cents;
  bidSeenAt: string;
  estRetailCents: Cents | null;
  truckingCents: Cents | null;
  auction: string;
  url: string;
  imageUrl: string;
  fetchedAt: string;
  dataStatus: "ready" | "partial" | "error";
  dataError: string;
  flags: string[];
}

export type CompKind = "ask" | "ended";

export interface CompRow {
  id: string;
  kind: CompKind;
  title: string;
  year: number | null;
  trim: string;
  odometer: number | null;
  distanceMi: number | null;
  priceCents: Cents;
  date: string;
  location: string;
  damage: string;
  source: string;
  url: string;
  included: boolean;
  reason: string;
  intrinsicIncluded: boolean;
  intrinsicReason: string;
  matchBasis?: string;
  provenance: ProvenanceRef;
}

export interface ProvenanceRef {
  provider: string;
  endpoint: string;
  priceUsd: number;
  fetchedAt: string;
  cached: boolean;
}

export interface EvidenceBundle {
  lotId: string;
  asks: CompRow[];
  ended: CompRow[];
  askMedianCents: Cents | null;
  askIncludedCount: number;
  askExcludedCount: number;
  endedMedianCents: Cents | null;
  endedIncludedCount: number;
  endedExcludedCount: number;
}

export interface FeeLine {
  label: string;
  amountCents: Cents;
  note?: string;
}

export interface BidNumbers {
  ceilingCents: Cents | null;
  verdict: Verdict;
  verdictReason: string;
  headroomCents: Cents | null;
  askExitCents: Cents | null;
  clearingExitCents: Cents | null;
  exitUsedCents: Cents | null;
  anchorUsed: "ask" | "clearing" | "none";
  askMedianCents: Cents | null;
  endedMedianCents: Cents | null;
  feesAtCeilingCents: Cents | null;
  feeLines: FeeLine[];
  targetMarginCents: Cents | null;
  actualMarginCents: Cents | null;
  reconCents: Cents;
  truckingCents: Cents | null;
  bidSeenCents: Cents;
  basisLine: string;
  basisDetail: string;
  gatePassed: boolean;
  missingEvidence: string[];
  flags: string[];
  whatIf: boolean;
  policyVersion: number;
  askIncludedCount: number;
  endedIncludedCount: number;
  askExcludedCount: number;
  endedExcludedCount: number;
}

export interface LotView extends LotFacts {
  evidence: EvidenceBundle;
  policyEdgeCents: Cents;
  policyTitleFeeCents: Cents;
  policyCashCapCents: Cents;
  policyVersion: number;
  policyMinEndedBids: number;
  policyMinAsks: number;
  bidSeenOverrideCents: Cents | null;
  snapshotSig?: string;
}

export interface RunTotals {
  lotCount: number;
  bidCount: number;
  passCount: number;
  checkCount: number;
  noCeilingCount: number;
  ceilingTotalCents: Cents;
  headroomTotalCents: Cents;
  cashCapCents: Cents;
  overCapCents: Cents;
  flaggedCount: number;
  lockedCount: number;
}

export interface RunMeta {
  runId: string;
  title: string;
  createdAt: string;
  dataSource: DataSource;
  zip: string;
  calls: ProvenanceCall[];
  spendUsd: number;
  fetchedAt: string;
  policyVersion: number;
  feeProfileLabel: string;
  modelCalls: number;
}

export interface ProvenanceCall {
  provider: string;
  endpoint: string;
  purpose: string;
  priceUsd: number;
  rows: number;
  fetchedAt: string;
  cached: boolean;
  ok: boolean;
  error?: string;
  preview?: boolean;
}

export interface RunData {
  runId: string;
  title: string;
  createdAt: string;
  brief: string;
  policy: Policy;
  dataSource: DataSource;
  lots: LotView[];
  calls: ProvenanceCall[];
  spendUsd: number;
  fetchedAt: string;
  feeProfileLabel: string;
  warnings: string[];
}

export interface LockedCard {
  lockId: string;
  runId: string;
  lotId: string;
  vehicle: string;
  lockedAt: string;
  ceilingCents: Cents;
  bidSeenCents: Cents;
  verdict: Verdict;
  basisLine: string;
  basisDetail: string;
  stopRule: string;
  policyVersion: number;
  feeProfileLabel: string;
  parity: string;
  overrideReason: string | null;
  excludedAskIds: string[];
  excludedEndedIds: string[];
  feeLines: FeeLine[];
  anchorUsed: string;
  askExitCents: Cents;
  clearingExitCents: Cents;
}

export interface EffectivePolicy {
  cashCapDollars: number;
  marginPct: number;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
  edgeDollars: number;
  titleFeeDollars: number;
  minEndedBids: number;
  minAsks: number;
  version: number;
}

export interface LockResponse {
  card?: LockedCard;
  error?: string;
  code?: string;
}

export interface AuditResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  priceLiterals: number;
  queries: string[];
  mutations: string[];
  vars: string[];
  statementCount: number;
  source: "model" | "fallback";
}

export interface LotFixture {
  lot: LotFacts;
  asks: import("./comp-selection").RawComp[];
  ended: import("./comp-selection").RawComp[];
}

export interface ApiRunResponse {
  run: RunData;
  meta: RunMeta;
  error?: string;
}

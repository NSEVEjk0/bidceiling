import { effectiveFromPolicy } from "./bid-math";
import { selectComps } from "./comp-selection";
import { parseBrief, displayLotId, stripLotPrefix } from "./parse-brief";
import { mergeBriefPolicy, normalizePolicy } from "./policy";
export { mergeBriefPolicy, normalizePolicy } from "./policy";
import { PREVIEW_BY_ID, PREVIEW_FETCHED_AT, previewCalls } from "./preview-data";
import { fetchLiveRun } from "./monid";
import { RunError } from "./errors";
export { RunError } from "./errors";
import type { DataSource, LotFixture, LotView, Policy, RunData, RunMeta, ParsedBrief, ProvenanceCall } from "./types";

export function buildLotView(fixture: LotFixture, policy: Pick<Policy, "edgeDollars" | "titleFeeDollars" | "cashCapDollars" | "version" | "minEndedBids" | "minAsks">): LotView {
  const evidence = selectComps(fixture.lot, fixture.asks, fixture.ended);
  return {
    ...fixture.lot,
    evidence,
    policyEdgeCents: Math.round(policy.edgeDollars * 100),
    policyTitleFeeCents: Math.round(policy.titleFeeDollars * 100),
    policyCashCapCents: Math.round(policy.cashCapDollars * 100),
    policyVersion: policy.version,
    policyMinEndedBids: policy.minEndedBids,
    policyMinAsks: policy.minAsks,
    bidSeenOverrideCents: null,
  };
}

function buildMeta(run: RunData, extra?: Partial<RunMeta>): RunMeta {
  return {
    runId: run.runId,
    title: run.title,
    createdAt: run.createdAt,
    dataSource: run.dataSource,
    zip: run.policy.zip,
    calls: run.calls,
    spendUsd: run.spendUsd,
    fetchedAt: run.fetchedAt,
    policyVersion: run.policy.version,
    feeProfileLabel: run.feeProfileLabel,
    modelCalls: 0,
    ...extra,
  };
}

export function buildPreviewRun(briefText: string, policyInput?: Partial<Policy>): RunData {
  const basePolicy = normalizePolicy(policyInput);
  const parsed = parseBrief(briefText, basePolicy);
  const merged = mergeBriefPolicy(basePolicy, parsed);

  const refs = parsed.lotRefs.length ? parsed.lotRefs : ["84123456", "84900211", "85541007"];
  const fixtures: LotFixture[] = [];
  const warnings: string[] = ["Preview dataset — sample lots, comps and fee profile. Connect live market data to underwrite real auctions."];
  for (const ref of refs) {
    const key = stripLotPrefix(ref);
    const hit = PREVIEW_BY_ID[key];
    if (!hit) {
      warnings.push(`Preview workspace recognizes the sample lots (${Object.keys(PREVIEW_BY_ID).join(", ")}); ${displayLotId(ref)} was skipped.`);
      continue;
    }
    fixtures.push(hit);
  }
  if (!fixtures.length) {
    throw new RunError(
      `This workspace is running on the preview dataset. Use the sample lots (${Object.keys(PREVIEW_BY_ID).join(", ")}) to explore, or enable live market data on the server.`,
      "PREVIEW_UNKNOWN_LOTS",
      400,
    );
  }

  const views = fixtures.map((f) => buildLotView(f, merged));
  const calls = previewCalls(fixtures.map((f) => f.lot.lotId));
  const spendUsd = Math.round(calls.reduce((sum, c) => sum + c.priceUsd, 0) * 100) / 100;
  const runId = `prev_${views.map((v) => displayLotId(v.lotId)).join("_")}`;
  const createdAt = new Date().toISOString();

  return {
    runId,
    title: parsed.title,
    createdAt,
    brief: briefText,
    policy: merged,
    dataSource: "preview",
    lots: views,
    calls,
    spendUsd,
    fetchedAt: PREVIEW_FETCHED_AT,
    feeProfileLabel: "Copart U.S. non-licensed · salvage title · secured · live online bid (Dec 2026)",
    warnings,
  };
}

export async function buildRun(briefText: string, policyInput?: Partial<Policy>, opts: { forcePreview?: boolean } = {}): Promise<{ run: RunData; meta: RunMeta; parsed: ParsedBrief }> {
  const basePolicy = normalizePolicy(policyInput);
  const parsed = parseBrief(briefText, basePolicy);
  if (!parsed.lotRefs.length) {
    throw new RunError("Add at least one lot number (6–9 digits) to the run brief.", "NO_LOTS", 400);
  }
  const merged = mergeBriefPolicy(basePolicy, parsed);
  const liveEnabled = !opts.forcePreview && !!process.env.MONID_API_KEY && process.env.BIDCEILING_PREVIEW !== "1";
  const dataSource: DataSource = liveEnabled ? "live" : "preview";

  if (!liveEnabled) {
    const run = buildPreviewRun(briefText, merged);
    return { run, meta: buildMeta(run), parsed };
  }

  const live = await fetchLiveRun(parsed, merged);
  const views = live.fixtures.map((f) => buildLotView(f, merged));
  const spendUsd = Math.round(live.calls.reduce((sum, c) => sum + (c.ok ? c.priceUsd : 0), 0) * 10000) / 10000;
  const runId = `run_${live.fetchedAt.replace(/[^0-9]/g, "").slice(0, 14)}_${views.length}`;
  const run: RunData = {
    runId,
    title: parsed.title,
    createdAt: new Date().toISOString(),
    brief: briefText,
    policy: merged,
    dataSource,
    lots: views,
    calls: live.calls,
    spendUsd,
    fetchedAt: live.fetchedAt,
    feeProfileLabel: "Copart U.S. non-licensed · salvage title · secured · live online bid (Dec 2026)",
    warnings: live.warnings,
  };
  return { run, meta: buildMeta(run), parsed };
}

export function effectivePolicyForRun(run: RunData) {
  return effectiveFromPolicy(run.policy);
}

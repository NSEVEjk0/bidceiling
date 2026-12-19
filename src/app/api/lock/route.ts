import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { evaluateLot, POLICY_BOUNDS } from "@/lib/bid-math";
import { recomputeEvidence } from "@/lib/comp-selection";
import { FEE_PROFILE_LABEL } from "@/lib/fees";
import { formatStamp, usdFromCents } from "@/lib/format";
import { checkRate, clientKey } from "@/lib/rate-limit";
import { verifyLotView } from "@/lib/signing";
import type { LockedCard, LotView } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const effectiveSchema = z.object({
  marginPct: z.number(),
  reconDollars: z.number(),
  titleHaircutPct: z.number(),
  negHaircutPct: z.number(),
  bidSeenCents: z.number().optional(),
});

const bodySchema = z.object({
  runId: z.string().max(120).optional(),
  lotId: z.string().min(1).max(40),
  view: z.any(),
  policy: effectiveSchema,
  effective: effectiveSchema,
  clientCeilingCents: z.number().int().min(0),
  overrideReason: z.string().max(160).optional(),
});

function clampNum(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizeRunId(value: string | undefined): string {
  return String(value ?? "run").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "run";
}

export async function POST(req: Request) {
  const rl = checkRate(`lock:${clientKey(req)}`, 80, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many lock requests. Try again shortly." }, { status: 429 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid lock request." }, { status: 400 });

  const view = parsed.data.view as LotView;
  if (!view || typeof view !== "object" || view.lotId !== parsed.data.lotId || !view.evidence || !Array.isArray(view.evidence.asks) || !Array.isArray(view.evidence.ended)) {
    return NextResponse.json({ error: "The lot snapshot is incomplete. Rebuild the run sheet.", code: "SNAPSHOT_INVALID" }, { status: 409 });
  }
  if (!verifyLotView(view)) {
    return NextResponse.json({ error: "The lot snapshot failed its integrity check. Rebuild the run sheet before locking.", code: "SNAPSHOT_INVALID" }, { status: 409 });
  }

  const eff = parsed.data.effective;
  const committed = parsed.data.policy;
  const marginPct = clampNum(eff.marginPct, POLICY_BOUNDS.marginPct.min, POLICY_BOUNDS.marginPct.max);
  const reconDollars = clampNum(eff.reconDollars, POLICY_BOUNDS.reconDollars.min, POLICY_BOUNDS.reconDollars.max);
  const titleHaircutPct = clampNum(eff.titleHaircutPct, POLICY_BOUNDS.titleHaircutPct.min, POLICY_BOUNDS.titleHaircutPct.max);
  const negHaircutPct = clampNum(eff.negHaircutPct, POLICY_BOUNDS.negHaircutPct.min, POLICY_BOUNDS.negHaircutPct.max);

  const differs =
    Math.abs(marginPct - committed.marginPct) > 0.001 ||
    Math.abs(reconDollars - committed.reconDollars) > 0.5 ||
    Math.abs(titleHaircutPct - committed.titleHaircutPct) > 0.001 ||
    Math.abs(negHaircutPct - committed.negHaircutPct) > 0.001;
  const overrideReason = differs ? String(parsed.data.overrideReason ?? "").trim() : "";
  if (differs && overrideReason.length < 4) {
    return NextResponse.json(
      { error: "What-if assumptions cannot be locked without a recorded override reason.", code: "WHATIF_BLOCKED" },
      { status: 409 },
    );
  }

  // Recompute evidence medians/counts from the sealed rows and the client's inclusion toggles.
  const normalized: LotView = {
    ...view,
    evidence: recomputeEvidence({
      ...view.evidence,
      asks: view.evidence.asks.map((r) => ({ ...r, included: !!r.included })),
      ended: view.evidence.ended.map((r) => ({ ...r, included: !!r.included })),
    }),
  };

  const recomputed = evaluateLot(normalized, {
    marginPct,
    reconDollars,
    titleHaircutPct,
    negHaircutPct,
    bidSeenCents: parsed.data.effective.bidSeenCents ?? view.bidSeenOverrideCents ?? view.currentBidCents,
    edgeDollars: view.policyEdgeCents / 100,
    titleFeeDollars: view.policyTitleFeeCents / 100,
    minEndedBids: view.policyMinEndedBids,
    minAsks: view.policyMinAsks,
    policyVersion: view.policyVersion,
  });

  if (recomputed.ceilingCents == null) {
    return NextResponse.json(
      { error: recomputed.verdictReason || "No ceiling can be locked for this lot.", code: "NO_CEILING", verdict: recomputed.verdict },
      { status: 409 },
    );
  }

  const delta = Math.abs(recomputed.ceilingCents - parsed.data.clientCeilingCents);
  if (delta > 1) {
    return NextResponse.json(
      {
        error: `Ceiling changed on recompute (client ${usdFromCents(parsed.data.clientCeilingCents)} vs server ${usdFromCents(recomputed.ceilingCents)}). Review the basis and try again.`,
        code: "PARITY_MISMATCH",
      },
      { status: 409 },
    );
  }

  const lockedAt = new Date().toISOString();
  const card: LockedCard = {
    lockId: `lock_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
    runId: sanitizeRunId(parsed.data.runId),
    lotId: view.lotId,
    vehicle: view.vehicle,
    lockedAt,
    ceilingCents: recomputed.ceilingCents,
    bidSeenCents: recomputed.bidSeenCents,
    verdict: recomputed.verdict,
    basisLine: recomputed.basisLine,
    basisDetail: recomputed.basisDetail,
    stopRule: `STOP — the next bid over ${usdFromCents(recomputed.ceilingCents)} is a PASS.`,
    policyVersion: view.policyVersion,
    feeProfileLabel: FEE_PROFILE_LABEL,
    parity: "client = server ✓",
    overrideReason: differs ? overrideReason : null,
    excludedAskIds: normalized.evidence.asks.filter((r) => !r.included).map((r) => r.id),
    excludedEndedIds: normalized.evidence.ended.filter((r) => !r.included).map((r) => r.id),
    feeLines: recomputed.feeLines,
    anchorUsed: recomputed.anchorUsed,
    askExitCents: recomputed.askExitCents ?? 0,
    clearingExitCents: recomputed.clearingExitCents ?? 0,
  };

  return NextResponse.json(
    { card, parity: { ok: true, deltaCents: delta, lockedAt, serverTime: formatStamp(lockedAt, { date: true }) } },
    { headers: { "Cache-Control": "no-store" } },
  );
}

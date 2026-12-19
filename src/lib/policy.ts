import { DEFAULT_POLICY, POLICY_BOUNDS } from "./bid-math";
import { clamp } from "./format";
import type { ParsedBrief, Policy } from "./types";

export function normalizePolicy(input: Partial<Policy> | undefined): Policy {
  const p = { ...DEFAULT_POLICY, ...(input ?? {}) };
  return {
    ...p,
    marginPct: clamp(Number(p.marginPct), POLICY_BOUNDS.marginPct.min, POLICY_BOUNDS.marginPct.max),
    reconDollars: clamp(Number(p.reconDollars), POLICY_BOUNDS.reconDollars.min, POLICY_BOUNDS.reconDollars.max),
    titleHaircutPct: clamp(Number(p.titleHaircutPct), POLICY_BOUNDS.titleHaircutPct.min, POLICY_BOUNDS.titleHaircutPct.max),
    negHaircutPct: clamp(Number(p.negHaircutPct), POLICY_BOUNDS.negHaircutPct.min, POLICY_BOUNDS.negHaircutPct.max),
    edgeDollars: clamp(Number(p.edgeDollars), POLICY_BOUNDS.edgeDollars.min, POLICY_BOUNDS.edgeDollars.max),
    cashCapDollars: clamp(Number(p.cashCapDollars), POLICY_BOUNDS.cashCapDollars.min, POLICY_BOUNDS.cashCapDollars.max),
    titleFeeDollars: clamp(Number(p.titleFeeDollars), POLICY_BOUNDS.titleFeeDollars.min, POLICY_BOUNDS.titleFeeDollars.max),
    zip: /^\d{5}$/.test(String(p.zip)) ? String(p.zip) : DEFAULT_POLICY.zip,
    minEndedBids: DEFAULT_POLICY.minEndedBids,
    minAsks: DEFAULT_POLICY.minAsks,
    profile: "copart-nonlicensed-salvage-secured-live",
    version: Number.isFinite(Number(p.version)) ? Math.max(1, Math.round(Number(p.version))) : 1,
    updatedAt: typeof p.updatedAt === "string" && p.updatedAt ? p.updatedAt : new Date().toISOString(),
  };
}

export function mergeBriefPolicy(policy: Policy, parsed: ParsedBrief): Policy {
  return {
    ...policy,
    zip: parsed.zip || policy.zip,
    cashCapDollars: clamp(parsed.cashCapDollars, POLICY_BOUNDS.cashCapDollars.min, POLICY_BOUNDS.cashCapDollars.max),
    marginPct: clamp(parsed.marginPct, POLICY_BOUNDS.marginPct.min, POLICY_BOUNDS.marginPct.max),
    reconDollars: clamp(parsed.reconDollars, POLICY_BOUNDS.reconDollars.min, POLICY_BOUNDS.reconDollars.max),
  };
}

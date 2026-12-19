import { usdFromCents } from "./format";
import type { Policy } from "./types";

export function sampleBriefFor(policy: Policy): string {
  return [
    "Wednesday Atlanta run",
    "84123456, 84900211, 85541007",
    `${usdFromCents(Math.round(policy.cashCapDollars * 100))} cash cap · ${policy.marginPct}% margin · ZIP ${policy.zip}`,
  ].join("\n");
}

export function singleBriefFor(policy: Policy): string {
  return [
    "Friday Camry re-check",
    "84123456",
    `${usdFromCents(Math.round(policy.cashCapDollars * 100))} cash cap · ${policy.marginPct}% margin · ZIP ${policy.zip}`,
  ].join("\n");
}

export const DEFAULT_SAMPLE_BRIEF = "Wednesday Atlanta run\n84123456, 84900211, 85541007\n$18,000 cash cap · 28% margin · ZIP 30301";

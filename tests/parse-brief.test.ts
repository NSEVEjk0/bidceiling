import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY } from "@/lib/bid-math";
import { parseBrief, displayLotId, stripLotPrefix } from "@/lib/parse-brief";
import { buildPreviewRun, buildRun, RunError } from "@/lib/run-service";

describe("brief parser", () => {
  it("extracts title, lots, cap, margin and ZIP from a typical brief", () => {
    const text = "Wednesday Atlanta run\n84123456, 84900211, 85541007\n$18,000 cash cap · 28% margin · ZIP 30301";
    const parsed = parseBrief(text, DEFAULT_POLICY);
    expect(parsed.title).toBe("Wednesday Atlanta run");
    expect(parsed.lotRefs).toEqual(["84123456", "84900211", "85541007"]);
    expect(parsed.cashCapDollars).toBe(18000);
    expect(parsed.marginPct).toBe(28);
    expect(parsed.zip).toBe("30301");
  });

  it("handles prefixed lots, k-suffixed cap, recon and custom ZIP", () => {
    const text = "Single flood lot 1-85541007\nrecon $3,200 · margin 25% · cap $12k · zip 30318";
    const parsed = parseBrief(text, DEFAULT_POLICY);
    expect(parsed.lotRefs).toEqual(["1-85541007"]);
    expect(parsed.cashCapDollars).toBe(12000);
    expect(parsed.marginPct).toBe(25);
    expect(parsed.reconDollars).toBe(3200);
    expect(parsed.zip).toBe("30318");
  });

  it("does not confuse cash amounts with lot numbers", () => {
    const parsed = parseBrief("Cap $180,000 · budget 250000 · margin 30%\n84123456", DEFAULT_POLICY);
    expect(parsed.lotRefs).toEqual(["84123456"]);
  });

  it("falls back to a sensible title and keeps policy defaults", () => {
    const parsed = parseBrief("84123456 84900211", DEFAULT_POLICY);
    expect(parsed.title).toBe("Run list");
    expect(parsed.cashCapDollars).toBe(DEFAULT_POLICY.cashCapDollars);
    expect(parsed.marginPct).toBe(DEFAULT_POLICY.marginPct);
  });

  it("strips display prefixes", () => {
    expect(stripLotPrefix("1-84123456")).toBe("84123456");
    expect(displayLotId("0-84900211")).toBe("84900211");
  });
});

describe("preview run service", () => {
  it("builds a three-lot preview run with sample provenance", () => {
    const run = buildPreviewRun("Wednesday Atlanta run\n84123456, 84900211, 85541007\n$18,000 cash cap · 28% margin · ZIP 30301", DEFAULT_POLICY);
    expect(run.dataSource).toBe("preview");
    expect(run.lots).toHaveLength(3);
    expect(run.lots.map((l) => l.lotId)).toEqual(["84123456", "84900211", "85541007"]);
    expect(run.calls).toHaveLength(12);
    expect(run.spendUsd).toBe(0.15);
    expect(run.warnings[0]).toMatch(/Preview dataset/i);
    expect(run.policy.cashCapDollars).toBe(18000);
  });

  it("rejects unknown preview lots with a helpful error", () => {
    expect(() => buildPreviewRun("99999999", DEFAULT_POLICY)).toThrowError(RunError);
    try {
      buildPreviewRun("99999999", DEFAULT_POLICY);
    } catch (e) {
      expect((e as RunError).code).toBe("PREVIEW_UNKNOWN_LOTS");
      expect((e as RunError).message).toMatch(/84123456/);
    }
  });

  it("skips unknown lots when known sample lots are present", () => {
    const run = buildPreviewRun("Run\n84123456 99999999", DEFAULT_POLICY);
    expect(run.lots).toHaveLength(1);
    expect(run.warnings.some((w) => w.includes("99999999"))).toBe(true);
  });

  it("uses preview mode when no Monid key is configured", async () => {
    const prev = process.env.MONID_API_KEY;
    delete process.env.MONID_API_KEY;
    try {
      const { run, meta } = await buildRun("84123456", DEFAULT_POLICY);
      expect(run.dataSource).toBe("preview");
      expect(meta.dataSource).toBe("preview");
    } finally {
      if (prev !== undefined) process.env.MONID_API_KEY = prev;
    }
  });
});

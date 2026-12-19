import { describe, expect, it } from "vitest";
import { auditProgram, programAllowedNumbers } from "@/lib/audit";
import { EXAMPLE_PROGRAM, buildProgram, programValuesFor, systemPrompt, userMessage } from "@/lib/openui-prompt";

const allowed = programAllowedNumbers({
  marginPct: 28,
  reconDollars: 3200,
  titleHaircutPct: 15,
  negHaircutPct: 8,
  edgeDollars: 8000,
  cashCapDollars: 18000,
  titleFeeDollars: 15,
  zip: "30301",
  lotCount: 3,
});

describe("OpenUI program", () => {
  it("parses the canonical example cleanly", () => {
    const audit = auditProgram(EXAMPLE_PROGRAM, { allowedNumbers: allowed });
    expect(audit.errors).toEqual([]);
    expect(audit.ok).toBe(true);
    expect(audit.priceLiterals).toBe(0);
    expect(audit.vars.sort()).toEqual(["activeLot", "bidSeen", "marginPct", "negHaircutPct", "recon", "rev", "showCard", "titleHaircutPct"]);
    expect(audit.queries).toContain("run_list");
    expect(audit.mutations).toContain("lock_bid");
  });

  it("flags a model-written ceiling or comp price", () => {
    const tampered = EXAMPLE_PROGRAM.replace('"Copart non-licensed salvage profile · secured funds · live online bid"', '"Ceiling $7,525 from 21900 median"');
    const audit = auditProgram(tampered, { allowedNumbers: allowed });
    expect(audit.ok).toBe(false);
    expect(audit.priceLiterals).toBeGreaterThan(0);
  });

  it("accepts matching policy defaults and flags drifted ones", () => {
    const good = auditProgram(EXAMPLE_PROGRAM, {
      allowedNumbers: allowed,
      expectedDefaults: { marginPct: 28, reconDollars: 3200, titleHaircutPct: 15, negHaircutPct: 8 },
    });
    expect(good.ok).toBe(true);
    expect(good.errors).toEqual([]);
    const audit = auditProgram(EXAMPLE_PROGRAM, {
      allowedNumbers: allowed,
      expectedDefaults: { marginPct: 30, reconDollars: 3200, titleHaircutPct: 15, negHaircutPct: 8 },
    });
    expect(audit.ok).toBe(false);
    expect(audit.errors.join(" ")).toContain("$marginPct");
  });

  it("flags missing variables or tools", () => {
    const broken = EXAMPLE_PROGRAM.replace('lock = Mutation("lock_bid", {lotId: $activeLot, marginPct: $marginPct, recon: $recon, titleHaircutPct: $titleHaircutPct, negHaircutPct: $negHaircutPct, bidSeen: $bidSeen})', 'lock = Mutation("other", {})');
    const audit = auditProgram(broken, { allowedNumbers: allowed });
    expect(audit.ok).toBe(false);
    expect(audit.mutations).not.toContain("lock_bid");
  });

  it("builds a run-specific program", () => {
    const values = programValuesFor({ title: "Friday Macon run", lotCount: 2, cashCapDollars: 12000, marginPct: 32, zip: "31201", reconDollars: 2500, titleHaircutPct: 18, negHaircutPct: 6 });
    const program = buildProgram(values);
    expect(program).toContain("$marginPct = 32");
    expect(program).toContain("$recon = 2500");
    expect(program).toContain("Friday Macon run");
    expect(program).toContain("2 lots · $12,000 cash cap · 32% target margin · ZIP 31201");
    const audit = auditProgram(program, { allowedNumbers: programAllowedNumbers({ ...values, edgeDollars: 8000, titleFeeDollars: 15, zip: "31201" }) });
    expect(audit.errors).toEqual([]);
    expect(audit.ok).toBe(true);
  });

  it("generates a system prompt with the library and tools", () => {
    const prompt = systemPrompt();
    expect(prompt.length).toBeGreaterThan(4000);
    expect(prompt).toContain("BidDesk");
    expect(prompt).toContain("run_list");
    expect(prompt).toContain("lock_bid");
    expect(prompt).toContain("AssumptionPanel");
  });

  it("builds a user message", () => {
    const values = programValuesFor({ title: "Wednesday run", lotCount: 3, cashCapDollars: 18000, marginPct: 28, zip: "30301", reconDollars: 3200, titleHaircutPct: 15, negHaircutPct: 8 });
    const msg = userMessage(values);
    expect(msg).toContain("Wednesday run");
    expect(msg).toContain("$marginPct = 28");
  });
});

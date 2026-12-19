import { describe, expect, it } from "vitest";
import { generateProgramOnce } from "@/lib/generate";
import { auditProgram, programAllowedNumbers } from "@/lib/audit";
import { programValuesFor } from "@/lib/openui-prompt";

const cases = [
  ["Wednesday Atlanta run", 3, 18000, 28, "30301", 3200, 15, 8],
  ["Friday Macon single lot", 1, 12500, 32, "31201", 2500, 18, 6],
  ["Tuesday Dallas haul", 4, 22000, 30, "75201", 4000, 20, 10],
  ["Lone flood lot re-check", 1, 9000, 35, "31401", 1800, 25, 5],
  ["Weekend Birmingham run", 2, 15000, 26, "35203", 3000, 12, 7],
  ["Thursday Charlotte run", 5, 30000, 24, "28202", 3500, 16, 9],
].map(([title, lotCount, cashCapDollars, marginPct, zip, reconDollars, titleHaircutPct, negHaircutPct]) =>
  programValuesFor({ title: title as string, lotCount: lotCount as number, cashCapDollars: cashCapDollars as number, marginPct: marginPct as number, zip: zip as string, reconDollars: reconDollars as number, titleHaircutPct: titleHaircutPct as number, negHaircutPct: negHaircutPct as number }),
);

const runLive = process.env.RUN_LIVE_MODEL_TESTS === "1";

describe.skipIf(!runLive)("model reliability probe", () => {
  it("runs six varied briefs", async () => {
    const models = (process.env.PROBE_MODELS || "deepseek/deepseek-v4.1-flash-1214,google/gemini-3.7-flash").split(",");
    for (const model of models) {
      process.env.OPENUI_MODEL = model;
      let ok = 0;
      for (const v of cases) {
        const allowed = programAllowedNumbers({ ...v, edgeDollars: 8000, titleFeeDollars: 15, zip: v.zip });
        try {
          const out = await generateProgramOnce({ values: v });
          const audit = auditProgram(out.program, { allowedNumbers: allowed });
          if (audit.ok) ok += 1;
          console.log(`${model.split("/")[1]} | ${v.title} | ${out.ms}ms | ${audit.ok ? "OK" : "FAIL"} | ${audit.errors.slice(0,2).join(" ; ")}`);
        } catch (e) {
          console.log(`${model.split("/")[1]} | ${v.title} | ERROR ${(e as Error).message.slice(0,120)}`);
        }
      }
      console.log(`SUMMARY ${model}: ${ok}/${cases.length}`);
    }
    expect(true).toBe(true);
  }, 240000);
});

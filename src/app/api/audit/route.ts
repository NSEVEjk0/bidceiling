import { NextResponse } from "next/server";
import { z } from "zod";
import { auditProgram, programAllowedNumbers } from "@/lib/audit";
import { checkRate, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  program: z.string().min(1).max(24000),
  allowed: z.object({
    marginPct: z.number(),
    reconDollars: z.number(),
    titleHaircutPct: z.number(),
    negHaircutPct: z.number(),
    edgeDollars: z.number(),
    cashCapDollars: z.number(),
    titleFeeDollars: z.number(),
    zip: z.string(),
    lotCount: z.number(),
  }),
});

export async function POST(req: Request) {
  const rl = checkRate(`audit:${clientKey(req)}`, 160, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many audits. Try again shortly." }, { status: 429 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid audit request." }, { status: 400 });
  const audit = auditProgram(parsed.data.program, {
    allowedNumbers: programAllowedNumbers(parsed.data.allowed),
    expectedDefaults: {
      marginPct: parsed.data.allowed.marginPct,
      reconDollars: parsed.data.allowed.reconDollars,
      titleHaircutPct: parsed.data.allowed.titleHaircutPct,
      negHaircutPct: parsed.data.allowed.negHaircutPct,
    },
    source: "model",
  });
  return NextResponse.json(audit, { headers: { "Cache-Control": "no-store" } });
}

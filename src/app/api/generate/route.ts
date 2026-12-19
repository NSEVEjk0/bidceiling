import { NextResponse } from "next/server";
import { z } from "zod";
import { modelId, streamProgram } from "@/lib/generate";
import { checkRate, clientKey } from "@/lib/rate-limit";
import type { ProgramValues } from "@/lib/openui-prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const valuesSchema = z.object({
  title: z.string().trim().min(1).max(90),
  meta: z.string().trim().min(1).max(180),
  note: z.string().trim().min(1).max(160),
  lotCount: z.number().int().min(1).max(12),
  cashCapDollars: z.number().min(0).max(500000),
  zip: z.string().regex(/^\d{5}$/),
  marginPct: z.number().min(5).max(60),
  reconDollars: z.number().min(0).max(30000),
  titleHaircutPct: z.number().min(0).max(40),
  negHaircutPct: z.number().min(0).max(25),
});

const bodySchema = z.object({
  values: valuesSchema,
  repairErrors: z.array(z.string().max(300)).max(6).optional(),
});

function clean(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

export async function POST(req: Request) {
  const key = clientKey(req);
  const rl = checkRate(`generate:${key}`, 40, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "Too many interface builds from this workspace. Try again shortly." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid interface build request." }, { status: 400 });
  }
  const v = parsed.data.values;
  const values: ProgramValues = {
    ...v,
    title: clean(v.title),
    meta: clean(v.meta),
    note: clean(v.note),
  };
  try {
    const stream = await streamProgram({ values, repairErrors: parsed.data.repairErrors });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
        "X-BidCeiling-Model": modelId(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Interface generation failed";
    console.error("[generate] error", message);
    const status = /not configured/i.test(message) ? 503 : 502;
    return NextResponse.json({ error: "The interface compiler is unavailable. Try again or use the standard layout.", code: status === 503 ? "LLM_NOT_CONFIGURED" : "LLM_ERROR" }, { status });
  }
}

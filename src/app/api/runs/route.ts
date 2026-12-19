import { NextResponse } from "next/server";
import { z } from "zod";
import { buildRun, RunError } from "@/lib/run-service";
import { MonidError } from "@/lib/monid";
import { signLotViews } from "@/lib/signing";
import { checkDailyLiveBudget, checkRate, clientKey, recordLiveRun } from "@/lib/rate-limit";
import type { Policy } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const policySchema = z
  .object({
    marginPct: z.number().optional(),
    reconDollars: z.number().optional(),
    titleHaircutPct: z.number().optional(),
    negHaircutPct: z.number().optional(),
    edgeDollars: z.number().optional(),
    cashCapDollars: z.number().optional(),
    zip: z.string().optional(),
    titleFeeDollars: z.number().optional(),
    minEndedBids: z.number().optional(),
    minAsks: z.number().optional(),
    version: z.number().optional(),
    updatedAt: z.string().optional(),
  })
  .partial()
  .optional();

const bodySchema = z.object({
  brief: z.string().min(1).max(6000),
  policy: policySchema,
});

export async function POST(req: Request) {
  const key = clientKey(req);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with a run brief." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Add a run brief with at least one lot number." }, { status: 400 });
  }

  const liveEnabled = !!process.env.MONID_API_KEY && process.env.BIDCEILING_PREVIEW !== "1";
  if (liveEnabled) {
    const rl = checkRate(`runs:live:${key}`, 15, 10 * 60 * 1000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "Too many live runs from this workspace. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }
    const dailyLimit = Number(process.env.DAILY_LIVE_RUN_LIMIT || 80);
    const budget = checkDailyLiveBudget(dailyLimit);
    if (!budget.ok) {
      return NextResponse.json(
        { error: "The live data budget for today has been reached. Preview runs remain available." },
        { status: 429 },
      );
    }
  } else {
    const rl = checkRate(`runs:preview:${key}`, 90, 10 * 60 * 1000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "Too many runs from this workspace. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }
  }

  try {
    const { run, meta } = await buildRun(parsed.data.brief, parsed.data.policy as Partial<Policy> | undefined);
    if (liveEnabled) recordLiveRun();
    // Seal the lot rows and comparables so the lock route can verify the snapshot it recomputes.
    run.lots = signLotViews(run.lots);
    return NextResponse.json({ run, meta }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof RunError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    if (err instanceof MonidError) {
      const status = err.code === "MONID_BUDGET" ? 402 : err.code === "MONID_RATE_LIMIT" ? 429 : 502;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    console.error("[runs] unexpected error", err);
    return NextResponse.json({ error: "The run sheet could not be built. Try again." }, { status: 500 });
  }
}

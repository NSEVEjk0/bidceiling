import { NextResponse } from "next/server";
import { modelId, llmApiKey } from "@/lib/generate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const live = !!process.env.MONID_API_KEY && process.env.BIDCEILING_PREVIEW !== "1";
  return NextResponse.json(
    {
      ok: true,
      service: "bidceiling",
      version: "1.0.0",
      dataSource: live ? "live" : "preview",
      monidConfigured: !!process.env.MONID_API_KEY,
      llmConfigured: !!llmApiKey(),
      model: modelId(),
      time: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

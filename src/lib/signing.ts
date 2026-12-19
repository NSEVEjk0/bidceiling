import { createHmac, timingSafeEqual } from "node:crypto";
import type { CompRow, LotView } from "./types";

function secret(): string {
  return process.env.BIDCEILING_SIGNING_SECRET || "bidceiling-local-signing-secret-change-in-production";
}

function cleanRow(row: CompRow) {
  const { included: _included, reason: _reason, ...rest } = row;
  return rest;
}

function canonicalPayload(view: LotView): string {
  const { evidence, snapshotSig: _sig, bidSeenOverrideCents: _override, ...lot } = view;
  return JSON.stringify({
    lot,
    asks: evidence.asks.map(cleanRow),
    ended: evidence.ended.map(cleanRow),
  });
}

export function signLotView(view: LotView): string {
  return createHmac("sha256", secret()).update(canonicalPayload(view)).digest("hex");
}

export function signLotViews(views: LotView[]): LotView[] {
  return views.map((v) => {
    const { snapshotSig: _old, ...rest } = v;
    const signed = { ...rest, snapshotSig: "" };
    signed.snapshotSig = signLotView(signed);
    return signed;
  });
}

export function verifyLotView(view: LotView): boolean {
  if (!view || typeof view.snapshotSig !== "string" || view.snapshotSig.length !== 64) return false;
  const expected = signLotView(view);
  try {
    return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(view.snapshotSig, "hex"));
  } catch {
    return false;
  }
}

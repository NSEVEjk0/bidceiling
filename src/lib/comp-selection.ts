import type { Cents, CompKind, CompRow, EvidenceBundle, LotFacts, ProvenanceRef } from "./types";

export interface RawComp {
  id: string;
  kind: CompKind;
  title: string;
  year: number | null;
  trim: string;
  odometer: number | null;
  distanceMi: number | null;
  priceCents: Cents;
  date: string;
  location: string;
  state: string;
  damage: string;
  source: string;
  url: string;
  matchBasis?: string;
  provenance: ProvenanceRef;
}

export const SUN_BELT_STATES = new Set(["GA", "AL", "FL", "TN", "SC", "NC", "MS", "LA", "TX"]);

export const ASK_RADIUS_MI = 75;
export const ASK_ODOMETER_BAND = 0.15;
export const ENDED_ODOMETER_BAND = 0.25;

export function normalizeTrim(value: string | null | undefined): string {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function damageClass(value: string | null | undefined): string {
  const s = String(value ?? "").toUpperCase();
  if (!s) return "UNKNOWN";
  if (/WATER|FLOOD|IMMERSION/.test(s)) return "WATER";
  if (/FRONT/.test(s)) return "FRONT";
  if (/REAR|BACK/.test(s)) return "REAR";
  if (/SIDE/.test(s)) return "SIDE";
  if (/HAIL/.test(s)) return "HAIL";
  if (/BURN|FIRE/.test(s)) return "BURN";
  if (/THEFT|STRIP/.test(s)) return "THEFT";
  if (/UNDER|SUSPENSION/.test(s)) return "UNDERCARRIAGE";
  if (/MECH|ENGINE|TRANS/.test(s)) return "MECHANICAL";
  if (/ROOF/.test(s)) return "ROOF";
  if (/ALL OVER|MULTIPLE|MULTI/.test(s)) return "ALL OVER";
  return "OTHER";
}

export function medianCents(values: Cents[]): Cents | null {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!clean.length) return null;
  const mid = Math.floor(clean.length / 2);
  if (clean.length % 2) return Math.round(clean[mid]);
  return Math.round((clean[mid - 1] + clean[mid]) / 2);
}

function pctDiff(value: number, base: number): number {
  if (!base) return 0;
  return Math.abs(value - base) / base;
}

function askIntrinsicReason(lot: LotFacts, raw: RawComp): { ok: boolean; reason: string } {
  if (raw.priceCents <= 0) return { ok: false, reason: "No price" };
  if (lot.year != null && raw.year != null && raw.year !== lot.year) {
    return { ok: false, reason: `Wrong year (${raw.year} vs ${lot.year})` };
  }
  if (lot.trim && raw.trim && normalizeTrim(raw.trim) !== normalizeTrim(lot.trim)) {
    return { ok: false, reason: `Trim mismatch (${raw.trim} vs ${lot.trim})` };
  }
  if (lot.odometer != null && raw.odometer != null && raw.odometer > 0) {
    const diff = pctDiff(raw.odometer, lot.odometer);
    if (diff > ASK_ODOMETER_BAND) {
      return { ok: false, reason: `Odometer ${(diff * 100).toFixed(0)}% outside ±15%` };
    }
  }
  if (raw.distanceMi != null && raw.distanceMi > ASK_RADIUS_MI) {
    return { ok: false, reason: `Distance ${Math.round(raw.distanceMi)} mi > 75 mi` };
  }
  return { ok: true, reason: "In band" };
}

function endedIntrinsicReason(lot: LotFacts, raw: RawComp): { ok: boolean; reason: string } {
  if (raw.priceCents <= 0) return { ok: false, reason: "No final bid — not ended" };
  if (raw.id === lot.lotId) return { ok: false, reason: "Subject lot" };
  if (lot.year != null && raw.year != null && raw.year !== lot.year) {
    return { ok: false, reason: `Wrong year (${raw.year} vs ${lot.year})` };
  }
  if (lot.trim && raw.trim && normalizeTrim(raw.trim) !== normalizeTrim(lot.trim)) {
    return { ok: false, reason: `Trim mismatch (${raw.trim} vs ${lot.trim})` };
  }
  if (lot.odometer != null && raw.odometer != null && raw.odometer > 0) {
    const diff = pctDiff(raw.odometer, lot.odometer);
    if (diff > ENDED_ODOMETER_BAND) {
      return { ok: false, reason: `Odometer ${(diff * 100).toFixed(0)}% outside ±25%` };
    }
  }
  const lotDamage = damageClass(lot.damage);
  const rawDamage = damageClass(raw.damage);
  if (lotDamage !== "UNKNOWN" && rawDamage !== "UNKNOWN" && lotDamage !== rawDamage) {
    return { ok: false, reason: `Damage class mismatch (${raw.damage || rawDamage} vs ${lot.damage || lotDamage})` };
  }
  if (raw.state && !SUN_BELT_STATES.has(raw.state.toUpperCase())) {
    return { ok: false, reason: `Outside Sun Belt (${raw.state.toUpperCase()})` };
  }
  return { ok: true, reason: raw.matchBasis === "similar-lot" ? "In band · similar lot" : "In band" };
}

function toCompRow(raw: RawComp, ok: boolean, reason: string): CompRow {
  return {
    id: raw.id,
    kind: raw.kind,
    title: raw.title,
    year: raw.year,
    trim: raw.trim,
    odometer: raw.odometer,
    distanceMi: raw.distanceMi,
    priceCents: raw.priceCents,
    date: raw.date,
    location: raw.location,
    damage: raw.damage,
    source: raw.source,
    url: raw.url,
    included: ok,
    reason,
    intrinsicIncluded: ok,
    intrinsicReason: reason,
    matchBasis: raw.matchBasis,
    provenance: raw.provenance,
  };
}

export function selectComps(lot: LotFacts, rawAsks: RawComp[], rawEnded: RawComp[]): EvidenceBundle {
  // Asks: classify, then drop statistical outliers among the in-band set when n >= 5.
  const askBase = rawAsks.map((raw) => {
    const check = askIntrinsicReason(lot, raw);
    return { raw, ...check };
  });
  const inBandAsks = askBase.filter((a) => a.ok);
  const baseMedian = medianCents(inBandAsks.map((a) => a.raw.priceCents));
  const asks: CompRow[] = askBase.map((a) => {
    if (!a.ok) return toCompRow(a.raw, false, a.reason);
    if (baseMedian != null && inBandAsks.length >= 5) {
      const ratio = a.raw.priceCents / baseMedian;
      if (ratio > 1.4) {
        return toCompRow(a.raw, false, `Ask outlier (+${Math.round((ratio - 1) * 100)}% vs median)`);
      }
      if (ratio < 0.6) {
        return toCompRow(a.raw, false, `Ask outlier (−${Math.round((1 - ratio) * 100)}% vs median)`);
      }
    }
    return toCompRow(a.raw, true, "In band");
  });

  // Ended bids: only rows with a final bid and in-band attributes. Dedupe by id.
  const seen = new Set<string>();
  const ended: CompRow[] = [];
  for (const raw of rawEnded) {
    if (seen.has(raw.id)) continue;
    seen.add(raw.id);
    const check = endedIntrinsicReason(lot, raw);
    ended.push(toCompRow(raw, check.ok, check.reason));
  }

  return recomputeEvidence({
    lotId: lot.lotId,
    asks,
    ended,
    askMedianCents: null,
    askIncludedCount: 0,
    askExcludedCount: 0,
    endedMedianCents: null,
    endedIncludedCount: 0,
    endedExcludedCount: 0,
  });
}

export function recomputeEvidence(bundle: EvidenceBundle): EvidenceBundle {
  const includedAsks = bundle.asks.filter((c) => c.included);
  const includedEnded = bundle.ended.filter((c) => c.included);
  return {
    ...bundle,
    askMedianCents: medianCents(includedAsks.map((c) => c.priceCents)),
    askIncludedCount: includedAsks.length,
    askExcludedCount: bundle.asks.length - includedAsks.length,
    endedMedianCents: medianCents(includedEnded.map((c) => c.priceCents)),
    endedIncludedCount: includedEnded.length,
    endedExcludedCount: bundle.ended.length - includedEnded.length,
  };
}

export function setCompIncluded(bundle: EvidenceBundle, kind: CompKind, compId: string, included: boolean): EvidenceBundle {
  const update = (rows: CompRow[]): CompRow[] =>
    rows.map((row) => {
      if (row.id !== compId) return row;
      if (included) {
        return {
          ...row,
          included: true,
          reason: row.intrinsicIncluded ? row.intrinsicReason : `Included by you (was: ${row.intrinsicReason})`,
        };
      }
      return { ...row, included: false, reason: "Excluded by you" };
    });
  const next: EvidenceBundle = {
    ...bundle,
    asks: kind === "ask" ? update(bundle.asks) : bundle.asks,
    ended: kind === "ended" ? update(bundle.ended) : bundle.ended,
  };
  return recomputeEvidence(next);
}

export function toggleComp(bundle: EvidenceBundle, kind: CompKind, compId: string): EvidenceBundle {
  const list = kind === "ask" ? bundle.asks : bundle.ended;
  const row = list.find((c) => c.id === compId);
  if (!row) return bundle;
  return setCompIncluded(bundle, kind, compId, !row.included);
}

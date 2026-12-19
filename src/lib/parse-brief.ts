import { POLICY_BOUNDS } from "./bid-math";
import { clamp } from "./format";
import type { ParsedBrief, Policy } from "./types";

export const PREVIEW_LOT_IDS = ["84123456", "84900211", "85541007"] as const;

export function stripLotPrefix(value: string): string {
  return value.replace(/^[01]-/, "");
}

export function normalizeLotRef(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function displayLotId(value: string): string {
  const ref = normalizeLotRef(value);
  return ref.replace(/^[01]-/, "");
}

function parseMoneyToken(num: string, suffix?: string | null): number | null {
  const base = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const s = (suffix ?? "").toLowerCase();
  if (s === "k") return base * 1000;
  if (s === "m") return base * 1_000_000;
  return base;
}

export function parseBrief(text: string, policy: Policy): ParsedBrief {
  const raw = String(text ?? "").replace(/\r\n/g, "\n").trim();
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);

  // Lot references: 6-9 digit lot numbers, optionally 0- / 1- prefixed.
  // Exclude dollar amounts, cap/budget shorthand, and numbers inside longer tokens.
  const lotRefs: string[] = [];
  const seen = new Set<string>();
  const lotPattern = /(^|[^\d$])((?:[01]-)?\d{6,9})(?![\d])/g;
  let m: RegExpExecArray | null;
  while ((m = lotPattern.exec(raw)) !== null) {
    const before = m[1];
    const token = m[2];
    const after = raw.slice(m.index + m[0].length, m.index + m[0].length + 2);
    if (before === "$") continue;
    if (/^[kKmM]\b/.test(after)) continue;
    // Skip if immediately preceded by "cap"/"budget" style amount context.
    const startIdx = m.index + before.length;
    const beforeText = raw.slice(Math.max(0, startIdx - 18), startIdx).toLowerCase();
    const afterText = raw.slice(startIdx + token.length, startIdx + token.length + 16).toLowerCase();
    if (/(cap|budget)\s*[:=]?\s*\$?\s*$/.test(beforeText)) continue;
    if (/^\s*(cash\s*)?(cap|budget)\b/.test(afterText)) continue;
    if (/^\s*[km]\b/.test(afterText)) continue;
    if (/^\d{4}-\d{2}-\d{2}/.test(raw.slice(startIdx))) continue;
    const normalized = normalizeLotRef(token);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      lotRefs.push(normalized);
    }
  }

  // Title: first line with letters that is not just lot numbers.
  let title = "";
  for (const line of lines) {
    const withoutLots = line.replace(/(?:[01]-)?\d{6,9}/g, "").replace(/[^A-Za-z]/g, "");
    if (withoutLots.length >= 3) {
      title = line.length > 72 ? line.slice(0, 69).trimEnd() + "…" : line;
      break;
    }
  }
  if (!title) title = lotRefs.length === 1 ? `Lot ${displayLotId(lotRefs[0])} re-check` : "Run list";

  // Cash cap / budget.
  let cashCapDollars = policy.cashCapDollars;
  const capPatterns = [
    /\$\s?([\d,]+(?:\.\d+)?)\s*([kKmM])?\s*(?:cash\s*)?(?:cap|budget)\b/i,
    /(?:cash\s*cap|cap|budget)\s*[:=]?\s*\$?\s*([\d,]+(?:\.\d+)?)\s*([kKmM])?\b/i,
  ];
  for (const re of capPatterns) {
    const hit = raw.match(re);
    if (hit) {
      const value = parseMoneyToken(hit[1], hit[2]);
      if (value != null && value > 0) {
        cashCapDollars = clamp(value, POLICY_BOUNDS.cashCapDollars.min, POLICY_BOUNDS.cashCapDollars.max);
        break;
      }
    }
  }

  // Target margin.
  let marginPct = policy.marginPct;
  const marginPatterns = [
    /(?:target\s+)?margin\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i,
    /(\d+(?:\.\d+)?)\s*%\s*(?:target\s*)?margin\b/i,
    /(\d+(?:\.\d+)?)\s*%\s*(?:target\s*)?(?:margin|profit)\b/i,
  ];
  for (const re of marginPatterns) {
    const hit = raw.match(re);
    if (hit) {
      const value = Number(hit[1]);
      if (Number.isFinite(value)) {
        marginPct = clamp(value, POLICY_BOUNDS.marginPct.min, POLICY_BOUNDS.marginPct.max);
        break;
      }
    }
  }

  // Recon reserve.
  let reconDollars = policy.reconDollars;
  const reconHit = raw.match(/recon(?:\s+reserve)?\s*[:=]?\s*\$?\s*([\d,]+(?:\.\d+)?)\s*([kKmM])?/i);
  if (reconHit) {
    const value = parseMoneyToken(reconHit[1], reconHit[2]);
    if (value != null) reconDollars = clamp(value, POLICY_BOUNDS.reconDollars.min, POLICY_BOUNDS.reconDollars.max);
  }

  // ZIP.
  let zip = policy.zip;
  const zipHit = raw.match(/(?:zip(?:\s*code)?\s*[:=]?\s*)(\d{5})\b/i) ?? raw.match(/\b(\d{5})\b/);
  if (zipHit) zip = zipHit[1];

  const notes = lines.filter((l) => /flood|water|run\s*(?:&|and)\s*drive|non[- ]?runner|stationary|keys|missing/i.test(l)).slice(0, 4);

  return { title, lotRefs, zip, cashCapDollars, marginPct, reconDollars, notes };
}

import { createParser } from "@openuidev/lang-core";
import spec from "../generated/openui.spec.json";
import type { AuditResult } from "./types";

const REQUIRED_VARS = ["activeLot", "showCard", "marginPct", "recon", "titleHaircutPct", "negHaircutPct", "rev", "bidSeen"];

export interface AuditOptions {
  allowedNumbers?: number[];
  expectedDefaults?: { marginPct: number; reconDollars: number; titleHaircutPct: number; negHaircutPct: number };
  source?: "model" | "fallback";
}

export function auditProgram(program: string, opts: AuditOptions = {}): AuditResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const allowed = new Set<number>([2026, 2025, 2024]);
  for (const n of opts.allowedNumbers ?? []) {
    if (Number.isFinite(n)) {
      allowed.add(Math.round(n));
      allowed.add(Math.round(n * 100));
      allowed.add(Math.round(n * 100) / 100);
    }
  }

  let queries: string[] = [];
  let mutations: string[] = [];
  let vars: string[] = [];
  let stateDecl: Record<string, unknown> = {};
  let statementCount = 0;
  let rootOk = false;

  try {
    const parser = createParser(spec.schema as never, spec.root);
    const parsed = parser.parse(program);
    statementCount = parsed.meta.statementCount;
    for (const e of parsed.meta.errors ?? []) {
      const msg = typeof e === "string" ? e : String((e as { message?: string }).message ?? JSON.stringify(e));
      errors.push(msg);
    }
    if (parsed.meta.incomplete) warnings.push("Program is incomplete");
    if (parsed.meta.unresolved?.length) warnings.push(`Unresolved references: ${parsed.meta.unresolved.join(", ")}`);
    if (parsed.meta.orphaned?.length) warnings.push(`Unreachable statements: ${parsed.meta.orphaned.join(", ")}`);
    rootOk = !!(parsed.root || parsed.rootExpression);
    if (!rootOk) errors.push("No usable root statement");
    stateDecl = parsed.stateDeclarations ?? {};
    vars = Object.keys(stateDecl).map((k) => k.replace(/^\$/, ""));
    const toolName = (ast: unknown): string | null => {
      if (!ast || typeof ast !== "object") return null;
      const node = ast as { k?: string; v?: unknown };
      return node.k === "Str" && typeof node.v === "string" ? node.v : null;
    };
    queries = (parsed.queryStatements ?? []).map((q) => toolName(q.toolAST) ?? q.statementId);
    mutations = (parsed.mutationStatements ?? []).map((m) => toolName(m.toolAST) ?? m.statementId);
  } catch (err) {
    errors.push(`Parser exception: ${err instanceof Error ? err.message : String(err)}`);
  }

  const missingVars = REQUIRED_VARS.filter((v) => !vars.includes(v));
  if (missingVars.length) errors.push(`Missing required variables: ${missingVars.map((v) => "$" + v).join(", ")}`);
  if (opts.expectedDefaults) {
    const defaults: [keyof NonNullable<AuditOptions["expectedDefaults"]>, string][] = [
      ["marginPct", "marginPct"],
      ["reconDollars", "recon"],
      ["titleHaircutPct", "titleHaircutPct"],
      ["negHaircutPct", "negHaircutPct"],
    ];
    for (const [key, varName] of defaults) {
      const raw = stateDecl["$" + varName] ?? stateDecl[varName];
      const n = Number(raw);
      if (!Number.isFinite(n) || Math.abs(n - opts.expectedDefaults[key]) > 0.001) {
        errors.push(`Variable $${varName} default is ${String(raw)}; expected ${opts.expectedDefaults[key]} from committed policy`);
      }
    }
  }
  if (!queries.includes("run_list")) errors.push('Missing the "run_list" Query statement');
  if (!mutations.includes("lock_bid")) errors.push('Missing the "lock_bid" Mutation statement');

  // Price-literal scan: any number >= 1000 outside variable defaults that is not an allowed
  // policy/brief value is treated as a model-written data value.
  let priceLiterals = 0;
  const priceSnippets: string[] = [];
  const lines = program.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("$")) continue;
    const matches = trimmed.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
    for (const raw of matches) {
      const cleaned = raw.replace(/,/g, "");
      const n = Number(cleaned);
      if (!Number.isFinite(n)) continue;
      if (n < 1000) continue;
      if (n >= 1900 && n <= 2100) continue; // years like Dec 2026
      if (allowed.has(Math.round(n))) continue;
      priceLiterals += 1;
      if (priceSnippets.length < 3) priceSnippets.push(raw);
    }
  }
  if (priceLiterals > 0) {
    errors.push(`Model wrote ${priceLiterals} data-like numeric literal${priceLiterals === 1 ? "" : "s"} (${priceSnippets.join(", ")})`);
  }

  // Extra guard: no data-looking currency string in component/function args other than BidDesk meta.
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("$") || trimmed.startsWith("runSheet = BidDesk(")) continue;
    if (/\$\s?\d{1,3}(?:,\d{3})+/.test(trimmed)) {
      if (priceLiterals === 0) errors.push("Currency string found outside the run meta");
      priceLiterals += 1;
    }
  }

  return {
    ok: errors.length === 0 && rootOk && priceLiterals === 0 && queries.includes("run_list") && mutations.includes("lock_bid") && missingVars.length === 0,
    errors,
    warnings,
    priceLiterals,
    queries,
    mutations,
    vars,
    statementCount,
    source: opts.source ?? "model",
  };
}

export function programAllowedNumbers(args: {
  marginPct: number;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
  edgeDollars: number;
  cashCapDollars: number;
  titleFeeDollars: number;
  zip: string;
  lotCount: number;
}): number[] {
  return [
    args.marginPct,
    args.reconDollars,
    args.titleHaircutPct,
    args.negHaircutPct,
    args.edgeDollars,
    args.cashCapDollars,
    args.titleFeeDollars,
    Number(args.zip),
    args.lotCount,
    15, // default haircuts
    20, // default title fulfillment
    8,
    28,
    3200,
    8000,
    18000,
    30301,
  ];
}

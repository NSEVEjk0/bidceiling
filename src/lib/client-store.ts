import { DEFAULT_POLICY } from "./bid-math";
import { normalizePolicy } from "./policy";
import type { AuditResult, Policy, RunData, RunMeta } from "./types";

const POLICY_KEY = "bidceiling.policy.v1";
const RUNS_KEY = "bidceiling.runs.v1";
const MAX_SAVED = 8;

export interface SavedRun {
  id: string;
  savedAt: string;
  brief: string;
  policy: Policy;
  run: RunData;
  meta: RunMeta;
  program: string;
  audit: AuditResult | null;
  model: string;
  fallback: boolean;
}

function hasStorage(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

export function loadPolicy(): Policy {
  if (!hasStorage()) return DEFAULT_POLICY;
  try {
    const raw = window.localStorage.getItem(POLICY_KEY);
    if (!raw) return DEFAULT_POLICY;
    return normalizePolicy(JSON.parse(raw) as Partial<Policy>);
  } catch {
    return DEFAULT_POLICY;
  }
}

export function savePolicy(policy: Policy): Policy {
  const next = normalizePolicy({ ...policy, version: Math.max(1, Number(policy.version) || 1), updatedAt: new Date().toISOString() });
  if (hasStorage()) {
    try {
      window.localStorage.setItem(POLICY_KEY, JSON.stringify(next));
    } catch {
      // storage full or blocked — policy stays in memory
    }
  }
  return next;
}

export function loadSavedRuns(): SavedRun[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedRun[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r) => r && r.id && r.program && r.run).slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

export function persistSavedRuns(runs: SavedRun[]): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, MAX_SAVED)));
  } catch {
    // ignore quota errors
  }
}

export function upsertSavedRun(run: SavedRun): SavedRun[] {
  const existing = loadSavedRuns().filter((r) => r.id !== run.id);
  const next = [run, ...existing].slice(0, MAX_SAVED);
  persistSavedRuns(next);
  return next;
}

export function removeSavedRun(id: string): SavedRun[] {
  const next = loadSavedRuns().filter((r) => r.id !== id);
  persistSavedRuns(next);
  return next;
}

export function makeSavedRun(input: Omit<SavedRun, "id" | "savedAt">): SavedRun {
  const id = `saved_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  return { ...input, id, savedAt: new Date().toISOString() };
}

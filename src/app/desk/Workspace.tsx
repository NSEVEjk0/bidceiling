"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Renderer, type ParseResult } from "@openuidev/react-lang";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  CircleAlert,
  Code2,
  Database,
  FileText,
  Menu,
  Monitor,
  Plus,
  Printer,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { DeskContext, library, type DeskContextValue } from "@/lib/openui-library";
import { Composer } from "./Composer";
import { sampleBriefFor, singleBriefFor } from "@/lib/sample-briefs";
import { PolicyDrawer, ProgramDrawer, ProvenanceDrawer } from "./Drawers";
import { Logo, LogoMark } from "@/components/Logo";
import { DEFAULT_POLICY, effectiveFromPolicy, evaluateLot } from "@/lib/bid-math";
import { toggleComp } from "@/lib/comp-selection";
import { formatDateTime, formatStamp, usdFromCents } from "@/lib/format";
import { parseBrief } from "@/lib/parse-brief";
import { mergeBriefPolicy, normalizePolicy } from "@/lib/policy";
import { buildProgram, programValuesFor, type ProgramValues } from "@/lib/program-format";
import { loadPolicy, loadSavedRuns, makeSavedRun, removeSavedRun, savePolicy, upsertSavedRun, type SavedRun } from "@/lib/client-store";
import type { AuditResult, LockedCard, LotView, Policy, RunData, RunMeta } from "@/lib/types";

type Phase = "idle" | "building" | "streaming" | "repairing" | "ready" | "error";
type DrawerKind = "program" | "provenance" | "policy" | null;

interface Health {
  ok: boolean;
  dataSource: "live" | "preview";
  monidConfigured: boolean;
  llmConfigured: boolean;
  model: string;
  version: string;
}

const FALLBACK_MODEL = "deepseek/deepseek-v4.1-flash-1214";

function auditApi(program: string, allowed: Record<string, unknown>, signal: AbortSignal): Promise<AuditResult | null> {
  return fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ program, allowed }),
    signal,
  })
    .then(async (res) => (res.ok ? ((await res.json()) as AuditResult) : null))
    .catch(() => null);
}

async function readStream(res: Response, onChunk: (acc: string) => void): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error("The interface stream was empty");
  const decoder = new TextDecoder();
  let acc = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += decoder.decode(value, { stream: true });
    onChunk(acc);
  }
  acc += decoder.decode();
  onChunk(acc);
  return acc;
}

interface GenRequestResult {
  ok: boolean;
  res?: Response;
  model?: string | null;
  error?: string;
  code?: string;
}

async function requestGeneration(values: ProgramValues, repairErrors: string[] | undefined, signal: AbortSignal): Promise<GenRequestResult> {
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values, repairErrors }),
      signal,
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return { ok: false, error: data.error || `Interface generation failed (${res.status})`, code: data.code };
    }
    return { ok: true, res, model: res.headers.get("X-BidCeiling-Model") };
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    return { ok: false, error: err instanceof Error ? err.message : "Interface generation failed" };
  }
}

export default function Workspace() {
  const [hydrated, setHydrated] = useState(false);
  const [policy, setPolicy] = useState<Policy>(DEFAULT_POLICY);
  const [savedRuns, setSavedRuns] = useState<SavedRun[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [view, setView] = useState<"composer" | "run">("composer");
  const [brief, setBrief] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [program, setProgram] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [run, setRun] = useState<RunData | null>(null);
  const [meta, setMeta] = useState<RunMeta | null>(null);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [model, setModel] = useState(FALLBACK_MODEL);
  const [fallback, setFallback] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [drawer, setDrawer] = useState<DrawerKind>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [whatIf, setWhatIfState] = useState(false);
  const [overrideArmed, setOverrideArmed] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [locking, setLocking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockedCount, setLockedCount] = useState(0);
  const [lockedCards, setLockedCards] = useState<LockedCard[]>([]);
  const [yardOpen, setYardOpen] = useState(false);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);

  const runRef = useRef<{ run: RunData | null; locks: Record<string, LockedCard> }>({ run: null, locks: {} });
  const metaRef = useRef<RunMeta | null>(null);
  const programRef = useRef("");
  const auditRef = useRef<AuditResult | null>(null);
  const fallbackRef = useRef(false);
  const modelRef = useRef(FALLBACK_MODEL);
  const overrideRef = useRef<{ armed: boolean; reason: string }>({ armed: false, reason: "" });
  const abortRef = useRef<AbortController | null>(null);
  const attemptRef = useRef(0);
  const sampleStartedRef = useRef(false);
  const startRunRef = useRef<(text: string) => void>(() => {});

  useEffect(() => {
    const loadedPolicy = loadPolicy();
    setPolicy(loadedPolicy);
    setBrief((b) => b || sampleBriefFor(loadedPolicy));
    setSavedRuns(loadSavedRuns());
    setHydrated(true);
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: Health) => {
        setHealth(d);
        if (d.model) {
          setModel(d.model);
          modelRef.current = d.model;
        }
      })
      .catch(() => {});
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!hydrated || sampleStartedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("sample") === "1") {
      sampleStartedRef.current = true;
      startRunRef.current(sampleBriefFor(policy));
      window.history.replaceState({}, "", "/desk");
    }
  }, [hydrated]);

  const resetOverrides = () => {
    overrideRef.current = { armed: false, reason: "" };
    setOverrideArmed(false);
    setOverrideReason("");
    setWhatIfState(false);
    setLockError(null);
  };

  const mutateLot = (lotId: string, updater: (lot: LotView) => LotView) => {
    const store = runRef.current;
    if (!store.run) return;
    const nextLots = store.run.lots.map((l) => (l.lotId === lotId ? updater(l) : l));
    const nextRun = { ...store.run, lots: nextLots };
    store.run = nextRun;
    setRun(nextRun);
  };

  const deskCtx = useMemo<DeskContextValue>(() => {
    const p = run?.policy ?? policy;
    return {
      policy: p,
      effectivePolicy: effectiveFromPolicy(p),
      runMeta: meta,
      whatIf,
      setWhatIf: (v: boolean) => setWhatIfState(v),
      overrideArmed,
      overrideReason,
      armOverride: (reason: string) => {
        overrideRef.current = { armed: true, reason };
        setOverrideReason(reason);
        setOverrideArmed(true);
        setLockError(null);
      },
      clearOverride: () => {
        overrideRef.current = { armed: false, reason: "" };
        setOverrideReason("");
        setOverrideArmed(false);
      },
      locking,
      lockError,
      clearLockError: () => setLockError(null),
      lockedCount,
      toggleComp: (lotId, kind, compId) => {
        mutateLot(lotId, (lot) => ({ ...lot, evidence: toggleComp(lot.evidence, kind, compId) }));
      },
      setBidSeen: (lotId, cents) => {
        mutateLot(lotId, (lot) => ({ ...lot, bidSeenOverrideCents: cents }));
      },
      clearLock: () => {},
    };
  }, [run, policy, meta, whatIf, overrideArmed, overrideReason, locking, lockError, lockedCount]);

  // Refs used by the stable tool provider.
  const lockingRef = useRef(false);
  const uiLockingRef = () => lockingRef.current;
  const setLockingRef = (v: boolean) => {
    lockingRef.current = v;
  };

  const toolProvider = useMemo(
    () => ({
      run_list: async () => {
        const store = runRef.current;
        if (!store.run) throw new Error("Run data is not ready yet");
        return { rows: store.run.lots };
      },
      lock_bid: async (args: Record<string, unknown>) => {
        const store = runRef.current;
        const activeRun = store.run;
        if (!activeRun) throw new Error("Run data is not ready yet");
        if (uiLockingRef()) throw new Error("A lock is already in progress");
        const lo = (v: unknown, fallback: number) => {
          const n = Number(v);
          return Number.isFinite(n) ? n : fallback;
        };
        const committed = activeRun.policy;
        const effective = {
          marginPct: lo(args.marginPct, committed.marginPct),
          reconDollars: lo(args.recon, committed.reconDollars),
          titleHaircutPct: lo(args.titleHaircutPct, committed.titleHaircutPct),
          negHaircutPct: lo(args.negHaircutPct, committed.negHaircutPct),
        };
        const differs =
          Math.abs(effective.marginPct - committed.marginPct) > 0.001 ||
          Math.abs(effective.reconDollars - committed.reconDollars) > 0.5 ||
          Math.abs(effective.titleHaircutPct - committed.titleHaircutPct) > 0.001 ||
          Math.abs(effective.negHaircutPct - committed.negHaircutPct) > 0.001;
        const reason = overrideRef.current.reason.trim();
        if (differs && (!overrideRef.current.armed || reason.length < 4)) {
          const msg = "What-if assumptions cannot be locked. Reset to policy or record an override reason.";
          setLockError(msg);
          throw new Error(msg);
        }
        const lotId = String(args.lotId ?? "");
        const view = activeRun.lots.find((l) => l.lotId === lotId);
        if (!view) {
          const msg = "Open a lot before locking a ceiling.";
          setLockError(msg);
          throw new Error(msg);
        }
        const bidSeenArg = Number(args.bidSeen);
        const bidSeenCents = Number.isFinite(bidSeenArg) && bidSeenArg > 0 ? Math.round(bidSeenArg) : view.bidSeenOverrideCents ?? view.currentBidCents;
        const viewToSend: LotView = { ...view, bidSeenOverrideCents: bidSeenCents };
        const clientBid = evaluateLot(viewToSend, {
          marginPct: effective.marginPct,
          reconDollars: effective.reconDollars,
          titleHaircutPct: effective.titleHaircutPct,
          negHaircutPct: effective.negHaircutPct,
          bidSeenCents,
          edgeDollars: view.policyEdgeCents / 100,
          titleFeeDollars: view.policyTitleFeeCents / 100,
          minEndedBids: view.policyMinEndedBids,
          minAsks: view.policyMinAsks,
          policyVersion: view.policyVersion,
        });
        if (clientBid.ceilingCents == null) {
          const msg = clientBid.verdictReason || "No ceiling can be locked for this lot.";
          setLockError(msg);
          throw new Error(msg);
        }
        setLocking(true);
        setLockingRef(true);
        setLockError(null);
        try {
          const res = await fetch("/api/lock", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              runId: activeRun.runId,
              lotId,
              view: viewToSend,
              policy: {
                marginPct: committed.marginPct,
                reconDollars: committed.reconDollars,
                titleHaircutPct: committed.titleHaircutPct,
                negHaircutPct: committed.negHaircutPct,
              },
              effective: { ...effective, bidSeenCents },
              clientCeilingCents: clientBid.ceilingCents,
              overrideReason: differs ? reason : undefined,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as { card?: LockedCard; error?: string };
          if (!res.ok || !data.card) {
            const msg = data.error || "The lock was not saved. Try again.";
            setLockError(msg);
            throw new Error(msg);
          }
          store.locks[lotId] = data.card;
          setLockedCount(Object.keys(store.locks).length);
          setLockedCards((prev) => [data.card!, ...prev.filter((c) => c.lotId !== lotId)]);
          return data.card;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "The lock was not saved. Try again.";
          if (!/lock was not saved|What-if|ceiling|evidence|snapshot/i.test(msg)) setLockError(msg);
          throw err;
        } finally {
          setLocking(false);
          setLockingRef(false);
        }
      },
    }),
    [],
  );

  function fallbackFlow(reason: string, values: ProgramValues, allowed: Record<string, unknown>, myAttempt: number, signal: AbortSignal) {
    if (attemptRef.current !== myAttempt) return Promise.resolve();
    const fb = buildProgram(values);
    programRef.current = fb;
    setProgram(fb);
    setIsStreaming(false);
    setFallback(true);
    fallbackRef.current = true;
    setNotice(reason);
    return auditApi(fb, allowed, signal).then((a) => {
      if (attemptRef.current !== myAttempt) return;
      if (a) {
        setAudit(a);
        auditRef.current = a;
      }
    });
  }

  async function generateAndAudit(values: ProgramValues, myAttempt: number, signal: AbortSignal, allowed: Record<string, unknown>) {
    const req = await requestGeneration(values, undefined, signal);
    if (attemptRef.current !== myAttempt) return;
    if (!req.ok) {
      const reason =
        req.code === "LLM_NOT_CONFIGURED"
          ? "The interface compiler is not configured on this server yet — the standard layout is shown."
          : "The interface compiler is unavailable — the standard layout is shown.";
      await fallbackFlow(reason, values, allowed, myAttempt, signal);
      return;
    }
    if (req.model) {
      modelRef.current = req.model;
      setModel(req.model);
    }
    setPhase("streaming");
    setIsStreaming(true);
    setNotice(null);
    const acc = await readStream(req.res!, (text) => {
      if (attemptRef.current === myAttempt) {
        programRef.current = text;
        setProgram(text);
      }
    });
    if (attemptRef.current !== myAttempt) return;
    setIsStreaming(false);
    programRef.current = acc;
    setProgram(acc);

    let audited = await auditApi(acc, allowed, signal);
    if (attemptRef.current !== myAttempt) return;
    if (!audited || !audited.ok) {
      setPhase("repairing");
      const repair = await requestGeneration(values, audited?.errors ?? ["Program did not pass audit"], signal);
      if (attemptRef.current !== myAttempt) return;
      if (repair.ok) {
        if (repair.model) {
          modelRef.current = repair.model;
          setModel(repair.model);
        }
        setIsStreaming(true);
        const acc2 = await readStream(repair.res!, (text) => {
          if (attemptRef.current === myAttempt) {
            programRef.current = text;
            setProgram(text);
          }
        });
        if (attemptRef.current !== myAttempt) return;
        setIsStreaming(false);
        programRef.current = acc2;
        setProgram(acc2);
        const audited2 = await auditApi(acc2, allowed, signal);
        if (attemptRef.current !== myAttempt) return;
        if (audited2 && audited2.ok) {
          setAudit(audited2);
          auditRef.current = audited2;
          setFallback(false);
          setNotice(null);
          return;
        }
        await fallbackFlow("The composed layout did not pass the server audit — the standard layout is shown.", values, allowed, myAttempt, signal);
        return;
      }
      await fallbackFlow("The composed layout did not pass the server audit — the standard layout is shown.", values, allowed, myAttempt, signal);
      return;
    }
    setAudit(audited);
    auditRef.current = audited;
  }

  async function startRun(briefText: string) {
    const parsed = parseBrief(briefText, policy);
    if (!parsed.lotRefs.length) {
      setError("Add at least one lot number (6–9 digits) to the run brief.");
      setView("composer");
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const myAttempt = ++attemptRef.current;
    setAttempt(myAttempt);
    const merged = mergeBriefPolicy(policy, parsed);
    const values = programValuesFor({
      title: parsed.title,
      lotCount: parsed.lotRefs.length,
      cashCapDollars: merged.cashCapDollars,
      marginPct: merged.marginPct,
      zip: merged.zip,
      reconDollars: merged.reconDollars,
      titleHaircutPct: merged.titleHaircutPct,
      negHaircutPct: merged.negHaircutPct,
    });
    const allowed = {
      marginPct: values.marginPct,
      reconDollars: values.reconDollars,
      titleHaircutPct: values.titleHaircutPct,
      negHaircutPct: values.negHaircutPct,
      edgeDollars: merged.edgeDollars,
      cashCapDollars: merged.cashCapDollars,
      titleFeeDollars: merged.titleFeeDollars,
      zip: merged.zip,
      lotCount: values.lotCount,
    };

    resetOverrides();
    setView("run");
    setPhase("building");
    setError("");
    setNotice(null);
    setProgram("");
    programRef.current = "";
    setAudit(null);
    auditRef.current = null;
    setRun(null);
    setMeta(null);
    metaRef.current = null;
    runRef.current = { run: null, locks: {} };
    setLockedCount(0);
    setLockedCards([]);
    setYardOpen(false);
    setFallback(false);
    fallbackRef.current = false;
    setParseErrors([]);
    setActiveSavedId(null);
    setDrawer(null);
    setBrief(briefText);
    setIsStreaming(false);

    let runFailed = false;
    const runPromise = fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: briefText, policy: merged }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { run?: RunData; meta?: RunMeta; error?: string };
        if (!res.ok || !data.run || !data.meta) throw new Error(data.error || "The run sheet could not be built.");
        if (attemptRef.current !== myAttempt) return;
        runRef.current.run = data.run;
        metaRef.current = data.meta;
        setRun(data.run);
        setMeta(data.meta);
        setLockedCount(0);
    setLockedCards([]);
    setYardOpen(false);
      })
      .catch((err) => {
        if (attemptRef.current !== myAttempt) return;
        if ((err as Error).name === "AbortError") return;
        runFailed = true;
        setError(err instanceof Error ? err.message : "The run sheet could not be built.");
        setPhase("error");
        setView("composer");
        controller.abort();
      });

    const genPromise = (async () => {
      try {
        await generateAndAudit(values, myAttempt, controller.signal, allowed);
      } catch (err) {
        if (attemptRef.current !== myAttempt) return;
        if ((err as Error).name === "AbortError" || controller.signal.aborted) return;
        await fallbackFlow("The interface compiler could not complete the layout — the standard layout is shown.", values, allowed, myAttempt, controller.signal);
      }
    })();

    await Promise.allSettled([runPromise, genPromise]);
    if (attemptRef.current !== myAttempt || runFailed || controller.signal.aborted) return;
    setPhase("ready");
    const active = runRef.current.run;
    const metaFinal = metaRef.current;
    const programFinal = programRef.current;
    if (active && metaFinal && programFinal) {
      const saved = makeSavedRun({
        brief: briefText,
        policy: active.policy,
        run: active,
        meta: { ...(metaFinal as RunMeta), modelCalls: 1 },
        program: programFinal,
        audit: auditRef.current,
        model: modelRef.current || health?.model || FALLBACK_MODEL,
        fallback: fallbackRef.current,
      });
      const next = upsertSavedRun(saved);
      setSavedRuns(next);
      setActiveSavedId(saved.id);
    }
  }
  startRunRef.current = startRun;

  function newRun() {
    abortRef.current?.abort();
    attemptRef.current += 1;
    resetOverrides();
    setView("composer");
    setPhase("idle");
    setError("");
    setNotice(null);
    setProgram("");
    programRef.current = "";
    setAudit(null);
    auditRef.current = null;
    setRun(null);
    setMeta(null);
    metaRef.current = null;
    runRef.current = { run: null, locks: {} };
    setLockedCount(0);
    setLockedCards([]);
    setYardOpen(false);
    setActiveSavedId(null);
    setDrawer(null);
    setIsStreaming(false);
    setRailOpen(false);
  }

  function openSaved(saved: SavedRun) {
    abortRef.current?.abort();
    attemptRef.current += 1;
    const myAttempt = attemptRef.current;
    setAttempt(myAttempt);
    runRef.current = { run: saved.run, locks: {} };
    metaRef.current = saved.meta;
    programRef.current = saved.program;
    auditRef.current = saved.audit;
    fallbackRef.current = saved.fallback;
    modelRef.current = saved.model;
    resetOverrides();
    setView("run");
    setPhase("ready");
    setError("");
    setNotice(null);
    setProgram(saved.program);
    setAudit(saved.audit);
    setFallback(saved.fallback);
    setModel(saved.model);
    setRun(saved.run);
    setMeta(saved.meta);
    setLockedCount(0);
    setLockedCards([]);
    setYardOpen(false);
    setParseErrors([]);
    setActiveSavedId(saved.id);
    setDrawer(null);
    setIsStreaming(false);
    setRailOpen(false);
  }

  function handleDeleteSaved(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const next = removeSavedRun(id);
    setSavedRuns(next);
    if (activeSavedId === id) setActiveSavedId(null);
  }

  function handleSavePolicy(nextPolicy: Policy) {
    const prevSample = sampleBriefFor(policy);
    const prevSingle = singleBriefFor(policy);
    const saved = savePolicy(normalizePolicy(nextPolicy));
    setPolicy(saved);
    if (!brief || brief === prevSample || brief === prevSingle) {
      setBrief(brief === prevSingle ? singleBriefFor(saved) : sampleBriefFor(saved));
    }
    setDrawer(null);
    setNotice(`Policy v${saved.version} saved — it applies to your next run.`);
  }

  function handleParseResult(result: ParseResult | null) {
    if (!result) return;
    const errs = (result.meta.errors ?? []).map((e) => (typeof e === "string" ? e : String((e as { message?: string }).message ?? JSON.stringify(e))));
    setParseErrors(errs);
  }

  function handleAction(event: { type: string; params: Record<string, unknown> }) {
    if (event.type === "open_url" && typeof event.params.url === "string") {
      window.open(event.params.url, "_blank", "noopener,noreferrer");
    }
  }

  const shellReady = program.includes("runSheet =");
  const working = phase === "building" || phase === "streaming" || phase === "repairing";
  const dataSourceLabel = run?.dataSource === "live" || meta?.dataSource === "live" ? "live" : health?.dataSource ?? "preview";
  const runPolicy = run?.policy ?? policy;

  return (
    <div className="app-shell">
      <aside className={`rail ${railOpen ? "is-open" : ""}`} aria-label="Workspace">
        <div className="rail__top">
          <Link href="/" className="rail__brand" aria-label="BidCeiling home">
            <LogoMark size={30} />
            <span>BidCeiling</span>
            <em>Desk</em>
          </Link>
          <button type="button" className="icon-btn rail__close" onClick={() => setRailOpen(false)} aria-label="Close menu">
            <X size={18} aria-hidden />
          </button>
        </div>

        <button type="button" className="btn btn--amber btn--full rail__new" onClick={newRun}>
          <Plus size={16} aria-hidden /> New run
        </button>

        <nav className="rail__nav" aria-label="Desk navigation">
          <button type="button" className={`rail__link ${view === "composer" ? "is-active" : ""}`} onClick={newRun}>
            <FileText size={16} aria-hidden /> Run brief
          </button>
          <button type="button" className={`rail__link ${drawer === "policy" ? "is-active" : ""}`} onClick={() => setDrawer("policy")}>
            <Settings2 size={16} aria-hidden /> Policy
            <span className="rail__link-meta">v{policy.version}</span>
          </button>
          <button type="button" className={`rail__link ${drawer === "provenance" ? "is-active" : ""}`} onClick={() => setDrawer("provenance")} disabled={!run}>
            <Database size={16} aria-hidden /> Data &amp; provenance
          </button>
          <button type="button" className={`rail__link ${drawer === "program" ? "is-active" : ""}`} onClick={() => setDrawer("program")} disabled={!program}>
            <Code2 size={16} aria-hidden /> Interface program
          </button>
        </nav>

        <div className="rail__section">
          <div className="rail__section-head">
            <span>Saved runs</span>
            <span>{savedRuns.length}</span>
          </div>
          {savedRuns.length === 0 ? (
            <p className="rail__empty">Completed runs save here on this device automatically.</p>
          ) : (
            <ul className="rail__runs">
              {savedRuns.map((s) => (
                <li key={s.id}>
                  <button type="button" className={`rail-run ${activeSavedId === s.id ? "is-active" : ""}`} onClick={() => openSaved(s)}>
                    <span className="rail-run__title">{s.run.title}</span>
                    <span className="rail-run__meta">
                      {s.run.lots.length} lot{s.run.lots.length === 1 ? "" : "s"} · {formatStamp(s.savedAt, { date: true })}
                    </span>
                    <span className="rail-run__badge">{s.run.dataSource === "live" ? "Live" : "Preview"}</span>
                  </button>
                  <button type="button" className="rail-run__del" onClick={(e) => handleDeleteSaved(s.id, e)} aria-label={`Delete ${s.run.title}`}>
                    <Trash2 size={13} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rail__bottom">
          <div className="rail__mode">
            <span className={`data-badge ${dataSourceLabel === "live" ? "data-badge--live" : "data-badge--preview"}`}>
              <span className="data-badge__dot" aria-hidden />
              {dataSourceLabel === "live" ? "Live via Monid" : "Preview data"}
            </span>
            <p>{dataSourceLabel === "live" ? "Bid.Cars + Carfax routed through Monid." : "Sample lots and comps. Live data activates with a Monid key."}</p>
          </div>
          <div className="rail__foot">
            <Link href="/docs">
              <BookOpen size={14} aria-hidden /> Docs
            </Link>
            <a href="https://github.com/NSEVEjk0/bidceiling" target="_blank" rel="noreferrer noopener">
              Support
            </a>
          </div>
          <p className="rail__local">
            <ShieldCheck size={12} aria-hidden /> Local workspace · runs stay in this browser
          </p>
        </div>
      </aside>
      {railOpen && <button type="button" className="rail-backdrop" aria-label="Close menu" onClick={() => setRailOpen(false)} />}

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar__left">
            <button type="button" className="icon-btn app-topbar__menu" onClick={() => setRailOpen(true)} aria-label="Open menu">
              <Menu size={18} aria-hidden />
            </button>
            <div className="app-topbar__crumbs">
              <Link href="/">BidCeiling</Link>
              <ChevronRight size={13} aria-hidden />
              <span>{view === "run" && run ? run.title : "New run"}</span>
            </div>
            {view === "run" && (
              <span className={`data-badge ${dataSourceLabel === "live" ? "data-badge--live" : "data-badge--preview"}`}>
                <span className="data-badge__dot" aria-hidden />
                {dataSourceLabel === "live" ? "Live via Monid" : "Preview data"}
              </span>
            )}
          </div>
          <div className="app-topbar__actions">
            {view === "run" && (
              <>
                {audit && (
                  <button type="button" className={`topbar-status ${audit.ok ? "topbar-status--ok" : "topbar-status--warn"}`} onClick={() => setDrawer("program")}>
                    {audit.ok ? <Check size={13} aria-hidden /> : <CircleAlert size={13} aria-hidden />}
                    {fallback ? "Standard layout" : audit.ok ? "Audit clean · 0 data literals" : "Audit needs attention"}
                  </button>
                )}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDrawer("program")}>
                  <Code2 size={15} aria-hidden /> <span className="hide-sm">Program</span>
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDrawer("provenance")}>
                  <Database size={15} aria-hidden /> <span className="hide-sm">Provenance</span>
                </button>
                {lockedCards.length > 0 && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setYardOpen(true)}>
                    <Monitor size={15} aria-hidden /> <span className="hide-sm">Yard board</span>
                  </button>
                )}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => window.print()}>
                  <Printer size={15} aria-hidden /> <span className="hide-sm">Print</span>
                </button>
              </>
            )}
            <button type="button" className="btn btn--ink btn--sm" onClick={newRun}>
              <Plus size={15} aria-hidden /> <span className="hide-sm">New run</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className="toast-banner" role="status">
            <ShieldCheck size={15} aria-hidden />
            <span>{notice}</span>
            <button type="button" className="icon-btn icon-btn--sm" onClick={() => setNotice(null)} aria-label="Dismiss notice">
              <X size={14} aria-hidden />
            </button>
          </div>
        )}

        <main className="app-content">
          {view === "composer" ? (
            <Composer
              brief={brief}
              sampleBrief={sampleBriefFor(policy)}
              singleBrief={singleBriefFor(policy)}
              policy={policy}
              dataSource={health?.dataSource ?? null}
              building={false}
              stage=""
              error={error}
              onBriefChange={setBrief}
              onBuild={(text) => {
                setBrief(text);
                void startRun(text);
              }}
              onEditPolicy={() => setDrawer("policy")}
            />
          ) : (
            <div className="run-view">
              {working && (
                <div className="build-strip" role="status" aria-live="polite">
                  <div className="build-strip__steps">
                    <span className={run ? "is-done" : "is-active"}>
                      {run ? <Check size={13} aria-hidden /> : <RefreshCw size={13} className="spin" aria-hidden />}
                      Evidence {run ? `· ${run.lots.length} lot${run.lots.length === 1 ? "" : "s"}` : "· pulling"}
                    </span>
                    <span className={program ? (isStreaming ? "is-active" : "is-done") : "is-wait"}>
                      {program && !isStreaming ? <Check size={13} aria-hidden /> : isStreaming ? <RefreshCw size={13} className="spin" aria-hidden /> : <span className="step-dot" />}
                      Interface {isStreaming ? "· composing" : program ? "· composed" : "· queued"}
                    </span>
                    <span className={audit ? (audit.ok ? "is-done" : "is-warn") : "is-wait"}>
                      {audit?.ok ? <Check size={13} aria-hidden /> : audit ? <CircleAlert size={13} aria-hidden /> : <span className="step-dot" />}
                      Audit {audit ? (audit.ok ? "· clean" : "· flagged") : "· pending"}
                    </span>
                  </div>
                  <div className="build-strip__bar" aria-hidden>
                    <div className={`build-strip__fill ${phase === "repairing" ? "is-repair" : ""}`} />
                  </div>
                </div>
              )}

              {run && meta && (
                <div className="run-head">
                  <div className="run-head__main">
                    <div className="eyebrow">
                      <span className="eyebrow__line" aria-hidden /> {run.dataSource === "live" ? "Live run" : "Preview run"}
                    </div>
                    <h1>{run.title}</h1>
                    <div className="run-head__meta">
                      <span>{run.lots.length} lot{run.lots.length === 1 ? "" : "s"}</span>
                      <span>{usdFromCents(Math.round(run.policy.cashCapDollars * 100))} cash cap</span>
                      <span>{run.policy.marginPct}% target margin</span>
                      <span>ZIP {run.policy.zip}</span>
                      <span>Fetched {formatStamp(meta.fetchedAt, { date: true })}</span>
                    </div>
                  </div>
                  <div className="run-head__side">
                    <div className="run-head__chip">
                      <span>Policy</span>
                      <strong>v{run.policy.version}</strong>
                    </div>
                    <div className="run-head__chip">
                      <span>Data</span>
                      <strong>{run.dataSource === "live" ? usdFromCents(Math.round(meta.spendUsd * 100), { precise: true }) : "Preview"}</strong>
                    </div>
                    <div className="run-head__chip">
                      <span>Composer</span>
                      <strong>{fallback ? "Standard" : "OpenUI"}</strong>
                    </div>
                  </div>
                </div>
              )}

              {error && view === "run" && (
                <div className="alert alert--danger" role="alert">
                  <CircleAlert size={16} aria-hidden />
                  <div>
                    <strong>The run sheet could not be built.</strong>
                    <span>{error}</span>
                  </div>
                </div>
              )}

              <div className="sheet-toolbar">
                <div className="sheet-toolbar__left">
                  <span className="sheet-toolbar__label">
                    <span className="live-dot" aria-hidden /> Interface
                  </span>
                  <span className="sheet-toolbar__hint">
                    {fallback ? "Standard layout" : "Composed for this run in OpenUI Lang"} · {model.split("/").slice(-1)[0]}
                  </span>
                </div>
                <div className="sheet-toolbar__right">
                  {meta && (
                    <>
                      <span>
                        <Database size={13} aria-hidden /> {meta.calls.filter((c) => c.ok).length} source call{meta.calls.filter((c) => c.ok).length === 1 ? "" : "s"}
                      </span>
                      <span>
                        <ShieldCheck size={13} aria-hidden /> {audit?.ok ? "0 data literals" : "audit pending"}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="sheet-canvas" id="print-area">
                {program ? (
                  <DeskContext.Provider value={deskCtx}>
                    <Renderer
                      key={attempt}
                      library={library}
                      response={program}
                      isStreaming={isStreaming}
                      toolProvider={toolProvider}
                      onAction={handleAction}
                      onParseResult={handleParseResult}
                      onError={(errs) => {
                        if (!isStreaming && errs.length) {
                          setParseErrors(errs.map((e) => `${e.source ? `[${e.source}] ` : ""}${e.message ?? JSON.stringify(e)}`));
                        }
                      }}
                      queryLoader={
                        <div className="query-loader">
                          <RefreshCw size={15} className="spin" aria-hidden /> Filling rows from the sealed snapshot…
                        </div>
                      }
                    />
                  </DeskContext.Provider>
                ) : null}

                {(!program || (!shellReady && isStreaming)) && (
                  <div className="stream-placeholder" aria-live="polite">
                    <div className="stream-placeholder__head">
                      <div>
                        <div className="eyebrow">
                          <span className="eyebrow__line" aria-hidden /> {phase === "repairing" ? "Repairing layout" : "Composing interface"}
                        </div>
                        <h2>{phase === "repairing" ? "Tightening the program…" : "Reading the run, pulling comps, writing the sheet."}</h2>
                        <p>The interface is being composed in OpenUI Lang for this exact run. The shell lands first; rows fill once the evidence resolves.</p>
                      </div>
                      <RefreshCw size={20} className="spin" aria-hidden />
                    </div>
                    <div className="stream-skeleton">
                      <div className="skeleton skeleton--xl" />
                      <div className="skeleton skeleton--lg" />
                      <div className="stream-skeleton__cards">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="stream-skeleton__card">
                            <div className="skeleton skeleton--sm" />
                            <div className="skeleton skeleton--md" />
                            <div className="skeleton skeleton--xl" />
                            <div className="skeleton skeleton--sm" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {view === "run" && run && (
                <div className="run-foot">
                  <p>
                    <ShieldCheck size={14} aria-hidden /> Decision support only. Verify recon, title and the final auction invoice before bidding. Not affiliated with
                    Copart, IAAI, Carfax or Bid.Cars.
                  </p>
                  <div className="run-foot__links">
                    <button type="button" className="link-button" onClick={() => setDrawer("program")}>
                      <Code2 size={13} aria-hidden /> View interface program
                    </button>
                    <button type="button" className="link-button" onClick={() => setDrawer("provenance")}>
                      <Database size={13} aria-hidden /> Data &amp; fee profile
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {yardOpen && lockedCards.length > 0 && (
        <div className="yard-board" role="dialog" aria-modal="true" aria-label="Yard board">
          <header className="yard-board__head">
            <div className="yard-board__brand">
              <LogoMark size={32} />
              <div>
                <span>BidCeiling · Yard board</span>
                <strong>{run?.title ?? "Run"} · {lockedCards.length} ceiling{lockedCards.length === 1 ? "" : "s"} locked</strong>
              </div>
            </div>
            <div className="yard-board__actions">
              <span className="yard-board__live">
                <span className="live-dot" aria-hidden /> {formatDateTime(new Date().toISOString())}
              </span>
              <button type="button" className="btn btn--outline-light btn--sm" onClick={() => setYardOpen(false)}>
                <X size={15} aria-hidden /> Close board
              </button>
            </div>
          </header>
          <div className="yard-board__grid">
            {lockedCards.map((card) => (
              <article key={card.lockId} className="yard-tile">
                <div className="yard-tile__top">
                  <span>Lot {card.lotId}</span>
                  <span className={`stamp ${card.verdict === "BID" ? "stamp--bid" : "stamp--pass"}`}>{card.verdict}</span>
                </div>
                <h2>{card.vehicle}</h2>
                <div className="yard-tile__ceiling">
                  <span>Max bid</span>
                  <strong>{usdFromCents(card.ceilingCents, { precise: true })}</strong>
                </div>
                <div className="yard-tile__stop">
                  <span>Stop rule</span>
                  <p>Next bid over <strong>{usdFromCents(card.ceilingCents)}</strong> is a PASS.</p>
                </div>
                <div className="yard-tile__meta">
                  <span>Bid seen {usdFromCents(card.bidSeenCents)}</span>
                  <span>{card.parity}</span>
                  <span>{formatStamp(card.lockedAt)}</span>
                </div>
                {card.overrideReason && <div className="yard-tile__override">Override: {card.overrideReason}</div>}
              </article>
            ))}
          </div>
          <footer className="yard-board__foot">
            <span>Decision support only · verify recon, title and final invoice · not affiliated with Copart, IAAI, Carfax or Bid.Cars</span>
            <span>Open this board on the shop TV or keep the yard card on your phone at the lane.</span>
          </footer>
        </div>
      )}
      {drawer === "program" && (
        <ProgramDrawer program={program} audit={audit} streaming={isStreaming || phase === "repairing"} model={model} fallback={fallback} parseErrors={parseErrors} onClose={() => setDrawer(null)} />
      )}
      {drawer === "provenance" && (
        <ProvenanceDrawer meta={meta} audit={audit} policy={runPolicy} model={model} fallback={fallback} onClose={() => setDrawer(null)} />
      )}
      {drawer === "policy" && (
        <PolicyDrawer policy={policy} activeRunPolicyVersion={view === "run" && run ? run.policy.version : null} onSave={handleSavePolicy} onClose={() => setDrawer(null)} />
      )}
    </div>
  );
}

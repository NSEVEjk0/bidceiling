"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { action, createLibrary, defineComponent, defineFunction, reactive, useStateField, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod/v4";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  ExternalLink,
  Gauge,
  Info,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { computeRunTotals, DEFAULT_POLICY, effectiveFromPolicy, evaluateLot } from "./bid-math";
import type { CompKind, EffectivePolicy, LockedCard, LotView, Policy, RunMeta, RunTotals, BidNumbers, Verdict } from "./types";
import { formatStamp, usdFromCents } from "./format";

export interface DeskContextValue {
  policy: Policy;
  effectivePolicy: EffectivePolicy;
  runMeta: RunMeta | null;
  whatIf: boolean;
  setWhatIf: (value: boolean) => void;
  overrideArmed: boolean;
  overrideReason: string;
  armOverride: (reason: string) => void;
  clearOverride: () => void;
  locking: boolean;
  lockError: string | null;
  clearLockError: () => void;
  lockedCount: number;
  toggleComp: (lotId: string, kind: CompKind, compId: string) => void;
  setBidSeen: (lotId: string, cents: number) => void;
  clearLock: () => void;
}

function defaultEffective(policy: Policy): EffectivePolicy {
  return effectiveFromPolicy(policy);
}

const defaultDeskContext: DeskContextValue = {
  policy: DEFAULT_POLICY,
  effectivePolicy: defaultEffective(DEFAULT_POLICY),
  runMeta: null,
  whatIf: false,
  setWhatIf: () => {},
  overrideArmed: false,
  overrideReason: "",
  armOverride: () => {},
  clearOverride: () => {},
  locking: false,
  lockError: null,
  clearLockError: () => {},
  lockedCount: 0,
  toggleComp: () => {},
  setBidSeen: () => {},
  clearLock: () => {},
};

export const DeskContext = createContext<DeskContextValue>(defaultDeskContext);
export function useDesk(): DeskContextValue {
  return useContext(DeskContext);
}

interface BoardOps {
  toggleComp: (kind: CompKind, compId: string) => void;
  bumpRev: () => void;
  bidSeenValue: number;
}
const BoardOpsContext = createContext<BoardOps | null>(null);

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function stampClass(verdict: Verdict | string | undefined): string {
  switch (verdict) {
    case "BID":
      return "stamp stamp--bid";
    case "PASS":
      return "stamp stamp--pass";
    case "CHECK":
      return "stamp stamp--check";
    case "NO CEILING":
      return "stamp stamp--none";
    case "PULLING":
      return "stamp stamp--pulling";
    default:
      return "stamp";
  }
}

function verdictCopy(verdict: Verdict | string | undefined): string {
  switch (verdict) {
    case "BID":
      return "Under ceiling";
    case "PASS":
      return "Above ceiling";
    case "CHECK":
      return "Evidence thin";
    case "NO CEILING":
      return "No ceiling";
    case "PULLING":
      return "Pulling";
    default:
      return String(verdict ?? "—");
  }
}

function FlagChips({ flags }: { flags: string[] | undefined }) {
  const list = (flags ?? []).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="chips chips--flags">
      {list.slice(0, 4).map((flag) => (
        <span key={flag} className={`chip chip--flag ${/WATER|FLOOD/i.test(flag) ? "chip--danger" : ""}`}>
          <TriangleAlert size={12} aria-hidden />
          {flag.length > 34 ? flag.slice(0, 31).trimEnd() + "…" : flag}
        </span>
      ))}
    </div>
  );
}

function DataBadge({ meta }: { meta: RunMeta | null }) {
  if (!meta) return null;
  const live = meta.dataSource === "live";
  return (
    <span className={`data-badge ${live ? "data-badge--live" : "data-badge--preview"}`}>
      <span className="data-badge__dot" aria-hidden />
      {live ? "Live via Monid" : "Preview data"}
    </span>
  );
}

function ProvenanceFooter({ meta }: { meta: RunMeta | null }) {
  if (!meta) return null;
  const okCalls = meta.calls.filter((c) => c.ok).length;
  return (
    <div className="provenance-footer">
      <span>
        <ShieldCheck size={13} aria-hidden /> {meta.dataSource === "live" ? "Live market data" : "Preview dataset"} · {okCalls} call{okCalls === 1 ? "" : "s"}
      </span>
      <span>{meta.dataSource === "live" ? usdFromCents(Math.round(meta.spendUsd * 100), { precise: true }) : "No live spend"}</span>
      <span>Fetched {formatStamp(meta.fetchedAt, { date: true })}</span>
      <span>Policy v{meta.policyVersion}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// BidDesk — root run sheet
// ---------------------------------------------------------------------------

const BidDesk = defineComponent({
  name: "BidDesk",
  description:
    "Root run sheet. Use it for every run list. Props: title (string), meta (string: lot count, cash cap, target margin, ZIP), totals (from @RunTotals), cards (array of LotCard refs, usually via @Each over lots.rows), optional note (string).",
  props: z.object({
    title: z.string(),
    meta: z.string(),
    totals: z.any().optional(),
    cards: z.array(z.lazy(() => LotCard.ref)).optional(),
    note: z.string().optional(),
  }),
  component: function BidDeskView({ props, renderNode }) {
    const ctx = useDesk();
    const totals = (props.totals ?? null) as RunTotals | null;
    const meta = ctx.runMeta;
    const pulling = !totals || totals.lotCount === 0;
    const cap = totals?.cashCapCents ?? 0;
    const planned = totals?.ceilingTotalCents ?? 0;
    const usedPct = cap > 0 ? Math.min(100, Math.round((planned / cap) * 100)) : 0;
    const over = totals ? totals.overCapCents : 0;

    return (
      <section className="desk" aria-label="Bid sheet">
        <header className="desk__head">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__line" aria-hidden /> Bid sheet
            </div>
            <h2 className="desk__title">{props.title || "Untitled run"}</h2>
            <p className="desk__meta">{props.meta}</p>
          </div>
          <div className="desk__head-right">
            <DataBadge meta={meta} />
            <div className="desk__stampline">
              <ShieldCheck size={14} aria-hidden />
              <span>Policy v{meta?.policyVersion ?? ctx.effectivePolicy.version} committed</span>
            </div>
          </div>
        </header>

        <div className="stat-row" aria-live="polite">
          <div className="stat-card">
            <span className="stat-card__label">Lots on sheet</span>
            <span className="stat-card__value">{pulling ? "—" : totals!.lotCount}</span>
            <span className="stat-card__sub">
              {pulling ? "Pulling live lots" : `${totals!.bidCount} under · ${totals!.passCount} pass · ${totals!.checkCount + totals!.noCeilingCount} held`}
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">Total max bid</span>
            <span className="stat-card__value">{pulling ? "—" : usdFromCents(planned)}</span>
            <span className="stat-card__sub">Sum of walk-away ceilings</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">Headroom at bid seen</span>
            <span className="stat-card__value">{pulling ? "—" : usdFromCents(totals!.headroomTotalCents)}</span>
            <span className="stat-card__sub">Before auction-day updates</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">Cash cap</span>
            <span className="stat-card__value">{usdFromCents(cap)}</span>
            <span className="stat-card__sub">{over > 0 ? `${usdFromCents(over)} over cap` : `${usedPct}% of cap planned`}</span>
          </div>
        </div>

        <div className={`cap-meter ${over > 0 ? "cap-meter--over" : ""}`} aria-label="Budget meter">
          <div className="cap-meter__head">
            <span>
              <Gauge size={14} aria-hidden /> Run budget
            </span>
            <span>
              {usdFromCents(planned)} planned of {usdFromCents(cap)}
            </span>
          </div>
          <div className="cap-meter__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usedPct}>
            <div className="cap-meter__fill" style={{ width: `${over > 0 ? 100 : usedPct}%` }} />
          </div>
          {over > 0 && (
            <p className="cap-meter__over">
              <CircleAlert size={13} aria-hidden /> This sheet plans {usdFromCents(over)} more than your cash cap. Pass on a lot or lower a policy assumption before locking.
            </p>
          )}
        </div>

        {pulling ? (
          <div className="cards-grid" aria-busy="true" aria-label="Loading lots">
            {[0, 1, 2].map((i) => (
              <div key={i} className="lot-card lot-card--skeleton">
                <div className="skeleton skeleton--sm" />
                <div className="skeleton skeleton--lg" />
                <div className="skeleton skeleton--md" />
                <div className="skeleton skeleton--xl" />
                <div className="skeleton skeleton--md" />
              </div>
            ))}
            <div className="pulling-note">
              <RefreshCw size={14} className="spin" aria-hidden />
              Pulling lot facts and comps through the data gateway…
            </div>
          </div>
        ) : (
          <div className="cards-grid">{renderNode(props.cards)}</div>
        )}

        {props.note && (
          <p className="desk__note">
            <Info size={13} aria-hidden /> {props.note}
          </p>
        )}
        <ProvenanceFooter meta={meta} />
      </section>
    );
  },
});

// ---------------------------------------------------------------------------
// LotCard — per-lot verdict card
// ---------------------------------------------------------------------------

const LotCard = defineComponent({
  name: "LotCard",
  description:
    "One lot card in the run sheet. Props: lot (a LotView row from lots.rows), bid (from @Evaluate(l, ...)), open (an action, usually @Set($activeLot, l.lotId)).",
  props: z.object({
    lot: z.any(),
    bid: z.any().optional(),
    open: action().optional(),
  }),
  component: function LotCardView({ props }) {
    const lot = props.lot as LotView | null | undefined;
    const bid = props.bid as BidNumbers | null | undefined;
    const triggerAction = useTriggerAction();
    const ctx = useDesk();
    if (!lot) {
      return (
        <article className="lot-card lot-card--skeleton" aria-busy="true">
          <div className="skeleton skeleton--sm" />
          <div className="skeleton skeleton--lg" />
          <div className="skeleton skeleton--xl" />
        </article>
      );
    }
    const verdict = bid?.verdict ?? "PULLING";
    const hasCeiling = bid?.ceilingCents != null;
    const flags = bid?.flags ?? lot.flags ?? [];
    const bidSeen = ctx.policy ? (lot.bidSeenOverrideCents ?? lot.currentBidCents) : lot.currentBidCents;
    const displaySeen = bid?.bidSeenCents ?? bidSeen;
    const isFlagged = flags.length > 0 || verdict === "NO CEILING" || verdict === "CHECK";

    return (
      <article className={`lot-card ${isFlagged ? "lot-card--flagged" : ""}`}>
        <div className="lot-card__top">
          <div>
            <div className="lot-card__kicker">
              <span>{lot.auction || "Copart"}</span>
              <span className="dot" aria-hidden />
              <span>Lot {lot.lotId}</span>
              {lot.location && (
                <>
                  <span className="dot" aria-hidden />
                  <span>{lot.location}</span>
                </>
              )}
            </div>
            <h3 className="lot-card__title">{lot.vehicle}</h3>
            <div className="chips">
              {lot.damage && <span className="chip">{lot.damage}</span>}
              {lot.titleBrand && <span className="chip">{lot.titleBrand}</span>}
              {lot.runDrive && <span className="chip">{lot.runDrive}</span>}
              {lot.odometer != null && <span className="chip">{lot.odometer.toLocaleString("en-US")} mi</span>}
            </div>
          </div>
          <div className="lot-card__stamp">
            <span className={stampClass(verdict)}>{verdict}</span>
            <span className="lot-card__stamp-sub">{verdictCopy(verdict)}</span>
          </div>
        </div>

        <div className="lot-card__numbers">
          <div>
            <span className="num-label">Bid seen</span>
            <span className="num-value num-value--muted">{usdFromCents(displaySeen)}</span>
            <span className="num-sub">as of {formatStamp(lot.bidSeenAt)}</span>
          </div>
          <div className="lot-card__ceiling">
            <span className="num-label">Max bid</span>
            {hasCeiling ? (
              <>
                <span className="num-value num-value--hero">{usdFromCents(bid!.ceilingCents!)}</span>
                <span className={`num-sub ${(bid!.headroomCents ?? 0) < 0 ? "num-sub--neg" : "num-sub--pos"}`}>
                  {bid!.headroomCents != null ? `${bid!.headroomCents >= 0 ? "+" : "−"}${usdFromCents(Math.abs(bid!.headroomCents))} headroom` : ""}
                </span>
              </>
            ) : (
              <>
                <span className="num-value num-value--none">—</span>
                <span className="num-sub">{verdict === "CHECK" ? "Evidence gate not met" : "Held — no point ceiling"}</span>
              </>
            )}
          </div>
        </div>

        {!hasCeiling && bid?.verdictReason && (
          <p className="lot-card__reason">
            <CircleAlert size={13} aria-hidden /> {bid.verdictReason}
          </p>
        )}

        <FlagChips flags={flags} />

        <div className="lot-card__foot">
          <div className="lot-card__comps">
            {bid ? (
              <>
                <span>
                  <strong>{bid.askIncludedCount}</strong> asks · <strong>{bid.endedIncludedCount}</strong> ended included
                </span>
                <span className="lot-card__comps-sub">
                  {bid.askExcludedCount + bid.endedExcludedCount} excluded
                  {hasCeiling && bid.anchorUsed !== "none" ? ` · ${bid.anchorUsed === "ask" ? "ask" : "clearing"} anchor binds` : ""}
                </span>
              </>
            ) : (
              <span>Evaluating comps…</span>
            )}
          </div>
          <button
            type="button"
            className="btn btn--ink btn--sm"
            onClick={() => triggerAction(`Open lot ${lot.lotId}`, undefined, props.open)}
          >
            Underwrite <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </article>
    );
  },
});

// ---------------------------------------------------------------------------
// AssumptionPanel — reactive policy / what-if controls
// ---------------------------------------------------------------------------

const AssumptionPanel = defineComponent({
  name: "AssumptionPanel",
  description:
    "What-if and policy controls for the open lot. Pass the four reactive variables in exact order: ($marginPct, $recon, $titleHaircutPct, $negHaircutPct). Values start at the committed policy. Changing any value enters WHAT-IF; the user must reset to policy or apply an override before locking.",
  props: z.object({
    marginPct: reactive(z.number()),
    reconDollars: reactive(z.number()),
    titleHaircutPct: reactive(z.number()),
    negHaircutPct: reactive(z.number()),
  }),
  component: function AssumptionPanelView({ props }) {
    const ctx = useDesk();
    const margin = useStateField("marginPct", props.marginPct);
    const recon = useStateField("reconDollars", props.reconDollars);
    const titleH = useStateField("titleHaircutPct", props.titleHaircutPct);
    const negH = useStateField("negHaircutPct", props.negHaircutPct);
    const p = ctx.effectivePolicy;
    const [reason, setReason] = useState("");
    const [overrideOpen, setOverrideOpen] = useState(false);

    const values = useMemo(
      () => ({
        marginPct: Number(margin.value ?? p.marginPct),
        reconDollars: Number(recon.value ?? p.reconDollars),
        titleHaircutPct: Number(titleH.value ?? p.titleHaircutPct),
        negHaircutPct: Number(negH.value ?? p.negHaircutPct),
      }),
      [margin.value, recon.value, titleH.value, negH.value, p],
    );
    const dirty =
      Math.abs(values.marginPct - p.marginPct) > 0.001 ||
      Math.abs(values.reconDollars - p.reconDollars) > 0.5 ||
      Math.abs(values.titleHaircutPct - p.titleHaircutPct) > 0.001 ||
      Math.abs(values.negHaircutPct - p.negHaircutPct) > 0.001;

    useEffect(() => {
      ctx.setWhatIf(dirty);
    }, [dirty, ctx]);

    useEffect(() => {
      if (!dirty) {
        setOverrideOpen(false);
        if (ctx.overrideArmed) ctx.clearOverride();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dirty]);

    const reset = () => {
      margin.setValue(p.marginPct);
      recon.setValue(p.reconDollars);
      titleH.setValue(p.titleHaircutPct);
      negH.setValue(p.negHaircutPct);
      ctx.clearOverride();
      setOverrideOpen(false);
      setReason("");
    };

    const applyOverride = () => {
      const trimmed = reason.trim();
      if (trimmed.length < 4) return;
      ctx.armOverride(trimmed);
      setOverrideOpen(false);
    };

    return (
      <section className={`panel assumption-panel ${dirty ? "assumption-panel--dirty" : ""}`} aria-label="Policy assumptions">
        <div className="panel__head">
          <span className="panel__kicker">
            <SlidersHorizontal size={14} aria-hidden /> Policy assumptions
          </span>
          {dirty ? (
            <span className="pill pill--warn">What-if</span>
          ) : (
            <span className="pill pill--ok">
              <Check size={12} aria-hidden /> Matches policy
            </span>
          )}
        </div>

        <div className="slider-grid">
          <label className="slider-row">
            <span className="slider-row__top">
              <span>Target margin</span>
              <strong>{values.marginPct}%</strong>
            </span>
            <input
              type="range"
              min={5}
              max={60}
              step={1}
              value={values.marginPct}
              onChange={(e) => margin.setValue(Number(e.target.value))}
              aria-label="Target margin percent"
            />
            <span className="slider-row__hint">Policy {p.marginPct}%</span>
          </label>

          <label className="slider-row">
            <span className="slider-row__top">
              <span>Recon reserve</span>
              <strong>{usdFromCents(Math.round(values.reconDollars * 100))}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={12000}
              step={100}
              value={values.reconDollars}
              onChange={(e) => recon.setValue(Number(e.target.value))}
              aria-label="Recon reserve dollars"
            />
            <span className="slider-row__hint">Policy {usdFromCents(Math.round(p.reconDollars * 100))}</span>
          </label>

          <label className="slider-row">
            <span className="slider-row__top">
              <span>Title haircut</span>
              <strong>{values.titleHaircutPct}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={values.titleHaircutPct}
              onChange={(e) => titleH.setValue(Number(e.target.value))}
              aria-label="Title haircut percent"
            />
            <span className="slider-row__hint">Policy {p.titleHaircutPct}%</span>
          </label>

          <label className="slider-row">
            <span className="slider-row__top">
              <span>Negotiation haircut</span>
              <strong>{values.negHaircutPct}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={values.negHaircutPct}
              onChange={(e) => negH.setValue(Number(e.target.value))}
              aria-label="Negotiation haircut percent"
            />
            <span className="slider-row__hint">Policy {p.negHaircutPct}%</span>
          </label>
        </div>

        {dirty && (
          <div className="whatif-box">
            <p>
              <TriangleAlert size={14} aria-hidden /> <strong>What-if only.</strong> These values cannot be locked. Reset to policy, or apply an override with a reason so it prints on the card.
            </p>
            {ctx.overrideArmed ? (
              <div className="override-active">
                <span>
                  <ShieldCheck size={14} aria-hidden /> Override armed: <em>{ctx.overrideReason}</em>
                </span>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => ctx.clearOverride()}>
                  Cancel
                </button>
              </div>
            ) : overrideOpen ? (
              <div className="override-form">
                <label htmlFor="override-reason" className="sr-only">
                  Override reason
                </label>
                <input
                  id="override-reason"
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this override justified? (prints on card)"
                  maxLength={120}
                />
                <button type="button" className="btn btn--ink btn--xs" disabled={reason.trim().length < 4} onClick={applyOverride}>
                  Apply override
                </button>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => setOverrideOpen(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <div className="whatif-actions">
                <button type="button" className="btn btn--secondary btn--sm" onClick={reset}>
                  <Undo2 size={14} aria-hidden /> Reset to policy
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOverrideOpen(true)}>
                  Apply override…
                </button>
              </div>
            )}
          </div>
        )}

        {!dirty && (
          <div className="policy-snapshot">
            <span>Committed: {p.marginPct}% margin</span>
            <span>{usdFromCents(Math.round(p.reconDollars * 100))} recon</span>
            <span>{p.titleHaircutPct}% title · {p.negHaircutPct}% negotiation</span>
            <span>{usdFromCents(Math.round(p.edgeDollars * 100))} edge</span>
          </div>
        )}
      </section>
    );
  },
});

// ---------------------------------------------------------------------------
// ActionButton — primary / secondary / lock guard
// ---------------------------------------------------------------------------

const ActionButton = defineComponent({
  name: "ActionButton",
  description:
    "Button that triggers an OpenUI action. Props: label (string), action (usually Action([@Run(lock), @Set($showCard, true)])), kind ('lock' | 'primary' | 'secondary' | 'ghost'; use 'lock' for the Lock ceiling button). The lock kind is automatically blocked during What-if unless an override is armed.",
  props: z.object({
    label: z.string(),
    action: action().optional(),
    kind: z.enum(["lock", "primary", "secondary", "ghost"]).optional(),
  }),
  component: function ActionButtonView({ props }) {
    const triggerAction = useTriggerAction();
    const ctx = useDesk();
    const isLock = (props.kind ?? "primary") === "lock";
    const blocked = isLock && ctx.whatIf && !ctx.overrideArmed;
    const disabled = blocked || (isLock && ctx.locking);
    const label = isLock && ctx.locking ? "Locking ceiling…" : props.label;

    return (
      <div className="action-button-wrap">
        <button
          type="button"
          className={`btn ${isLock ? "btn--lock" : props.kind === "ghost" ? "btn--ghost" : props.kind === "secondary" ? "btn--secondary" : "btn--ink"}`}
          disabled={disabled}
          aria-disabled={disabled}
          title={blocked ? "Reset to policy or apply an override to lock a ceiling." : undefined}
          onClick={() => {
            if (disabled) return;
            ctx.clearLockError();
            triggerAction(props.label, undefined, props.action);
          }}
        >
          {isLock ? ctx.locking ? <RefreshCw size={15} className="spin" aria-hidden /> : ctx.overrideArmed ? <LockOpen size={15} aria-hidden /> : <Lock size={15} aria-hidden /> : null}
          {label}
        </button>
        {blocked && <span className="action-button-hint">What-if only — reset to policy or apply an override to lock.</span>}
        {isLock && !blocked && ctx.overrideArmed && <span className="action-button-hint action-button-hint--warn">Override will be recorded on the card.</span>}
      </div>
    );
  },
});

// ---------------------------------------------------------------------------
// Board — single-lot underwriting screen
// ---------------------------------------------------------------------------

function Waterfall({ lot, bid }: { lot: LotView; bid: BidNumbers }) {
  const ctx = useDesk();
  const [feesOpen, setFeesOpen] = useState(false);
  const hasCeiling = bid.ceilingCents != null;
  const exitLabel = bid.anchorUsed === "ask" ? "Ask anchor exit" : bid.anchorUsed === "clearing" ? "Clearing anchor exit" : "Exit anchor";
  const exitValue = bid.exitUsedCents ?? 0;

  return (
    <section className={`panel waterfall ${!hasCeiling ? "waterfall--none" : ""}`} aria-label="Ceiling waterfall">
      <div className="panel__head">
        <span className="panel__kicker">
          <Lock size={14} aria-hidden /> How the ceiling is built
        </span>
        {ctx.whatIf && <span className="pill pill--warn">What-if</span>}
      </div>

      <div className="anchor-grid">
        <div className={`anchor-card ${hasCeiling && bid.anchorUsed === "ask" ? "anchor-card--used" : ""}`}>
          <span className="anchor-card__label">Ask anchor</span>
          <strong>{bid.askExitCents != null ? usdFromCents(bid.askExitCents, { precise: true }) : "Unavailable"}</strong>
          <span className="anchor-card__sub">
            {bid.askIncludedCount} in-band asks · {bid.askMedianCents != null ? `${usdFromCents(bid.askMedianCents)} median` : "—"}
          </span>
          <span className="anchor-card__tag">ASK · after policy haircuts</span>
        </div>
        <div className={`anchor-card ${hasCeiling && bid.anchorUsed === "clearing" ? "anchor-card--used" : ""}`}>
          <span className="anchor-card__label">Clearing anchor</span>
          <strong>{bid.clearingExitCents != null ? usdFromCents(bid.clearingExitCents, { precise: true }) : "Unavailable"}</strong>
          <span className="anchor-card__sub">
            {bid.endedIncludedCount} in-band ended bids · {bid.endedMedianCents != null ? `${usdFromCents(bid.endedMedianCents)} median` : "—"} + {usdFromCents(lot.policyEdgeCents)} edge
          </span>
          <span className="anchor-card__tag">ENDED BID · + POLICY EDGE</span>
        </div>
      </div>

      {hasCeiling ? (
        <>
          <div className="waterfall__rows">
            <div className="wf-row wf-row--start">
              <span>
                {exitLabel}
                <small>{bid.anchorUsed === "ask" ? "Ask median less policy title and negotiation haircuts" : "Ended-bid median plus the committed value-add edge"}</small>
              </span>
              <strong>{usdFromCents(exitValue, { precise: true })}</strong>
            </div>
            <div className="wf-row">
              <span>Recon reserve <small>Committed policy</small></span>
              <strong className="neg">−{usdFromCents(bid.reconCents, { precise: true })}</strong>
            </div>
            <div className="wf-row">
              <span>Transport estimate <small>Bid.Cars estimate</small></span>
              <strong className="neg">−{usdFromCents(bid.truckingCents ?? 0, { precise: true })}</strong>
            </div>
            <div className="wf-row wf-row--fees">
              <span>
                Fees at ceiling <small>{FEE_SHORT}</small>
              </span>
              <strong className="neg">−{usdFromCents(bid.feesAtCeilingCents ?? 0, { precise: true })}</strong>
            </div>
            <button type="button" className="wf-fees-toggle" onClick={() => setFeesOpen((v) => !v)} aria-expanded={feesOpen}>
              <ChevronDown size={14} className={feesOpen ? "rot" : ""} aria-hidden /> {feesOpen ? "Hide fee lines" : `Show ${bid.feeLines.length} fee lines`}
            </button>
            {feesOpen && (
              <div className="fee-lines">
                {bid.feeLines.map((line) => (
                  <div key={line.label} className="fee-line">
                    <span>
                      {line.label}
                      {line.note && <small>{line.note}</small>}
                    </span>
                    <span>{usdFromCents(line.amountCents, { precise: true })}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="wf-row">
              <span>Target margin <small>{Math.round((bid.targetMarginCents != null && bid.exitUsedCents ? (bid.targetMarginCents / bid.exitUsedCents) * 100 : 0))}% of exit</small></span>
              <strong className="neg">−{usdFromCents(bid.targetMarginCents ?? 0, { precise: true })}</strong>
            </div>
            <div className="wf-row wf-row--total">
              <span>
                Walk-away ceiling <small>Largest $25 bid that still clears margin</small>
              </span>
              <strong>{usdFromCents(bid.ceilingCents!, { precise: true })}</strong>
            </div>
          </div>
          <div className="waterfall__foot">
            <div>
              <span className="num-label">Bid seen</span>
              <strong>{usdFromCents(bid.bidSeenCents)}</strong>
            </div>
            <div>
              <span className="num-label">Headroom</span>
              <strong className={(bid.headroomCents ?? 0) >= 0 ? "pos" : "neg"}>
                {bid.headroomCents != null ? `${bid.headroomCents >= 0 ? "+" : "−"}${usdFromCents(Math.abs(bid.headroomCents))}` : "—"}
              </strong>
            </div>
            <div>
              <span className="num-label">Actual margin at ceiling</span>
              <strong>{usdFromCents(bid.actualMarginCents ?? 0, { precise: true })}</strong>
            </div>
          </div>
          <div className="stop-rule">
            <span className="stop-rule__label">Stop rule</span>
            <span>
              STOP — the next bid over <strong>{usdFromCents(bid.ceilingCents!)}</strong> is a PASS.
            </span>
          </div>
          {ctx.whatIf && (
            <div className="whatif-watermark" aria-hidden>
              WHAT-IF
            </div>
          )}
        </>
      ) : (
        <div className="held-state">
          <div className="held-state__icon">
            {bid.verdict === "NO CEILING" ? <CircleAlert size={22} aria-hidden /> : <Info size={22} aria-hidden />}
          </div>
          <div>
            <h4>{bid.verdict === "NO CEILING" ? "No ceiling issued" : "Held for more evidence"}</h4>
            <p>{bid.verdictReason}</p>
            {bid.missingEvidence.length > 0 && (
              <ul>
                {bid.missingEvidence.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            <p className="held-state__note">
              This tool does not print a point ceiling on incomplete evidence. Add or include more in-band comps, or confirm the missing condition, then re-evaluate.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

const FEE_SHORT = "Copart non-licensed salvage · secured · live online bid · Dec 2026";

function CompTable({
  title,
  subtitle,
  rows,
  kind,
  ops,
}: {
  title: string;
  subtitle: string;
  rows: LotView["evidence"]["asks"];
  kind: CompKind;
  ops: BoardOps | null;
}) {
  const included = rows.filter((r) => r.included);
  const excluded = rows.filter((r) => !r.included);
  const median = useMemo(() => {
    const vals = included.map((r) => r.priceCents).filter((v) => v > 0).sort((a, b) => a - b);
    if (!vals.length) return null;
    const mid = Math.floor(vals.length / 2);
    return vals.length % 2 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
  }, [included]);

  const rowEl = (row: (typeof rows)[number]) => (
    <tr key={row.id} className={row.included ? "" : "comp-row--excluded"}>
      <td>
        <div className="comp-title">{row.title}</div>
        <div className="comp-meta">
          {row.trim && <span>{row.trim}</span>}
          {row.odometer != null && <span>{row.odometer.toLocaleString("en-US")} mi</span>}
          {row.distanceMi != null && <span>{row.distanceMi} mi away</span>}
          {row.date && <span>{row.date}</span>}
          {row.location && <span>{row.location}</span>}
        </div>
        {!row.included && <div className="comp-reason">{row.reason}</div>}
      </td>
      <td className="comp-price">
        {row.priceCents > 0 ? usdFromCents(row.priceCents) : <span className="comp-noprice">No final bid</span>}
        <a href={row.url || "#"} target="_blank" rel="noreferrer noopener" className="comp-link" aria-label={`Open ${row.source} source`}>
          {row.source} <ArrowUpRight size={11} aria-hidden />
        </a>
      </td>
      <td className="comp-action">
        <button
          type="button"
          className={`btn btn--xs ${row.included ? "btn--ghost" : "btn--secondary"}`}
          onClick={() => ops?.toggleComp(kind, row.id)}
          aria-label={`${row.included ? "Exclude" : "Include"} ${row.title}`}
        >
          {row.included ? "Exclude" : "Include"}
        </button>
      </td>
    </tr>
  );

  return (
    <section className="comp-section">
      <div className="comp-section__head">
        <div>
          <h4>{title}</h4>
          <p>{subtitle}</p>
        </div>
        <div className="comp-summary">
          <span>{included.length} included</span>
          {median != null && <strong>Median {usdFromCents(median)}</strong>}
          {excluded.length > 0 && <span>{excluded.length} excluded</span>}
        </div>
      </div>
      {included.length > 0 && (
        <div className="table-wrap">
          <table className="comp-table">
            <thead>
              <tr>
                <th>Comparable</th>
                <th>Price</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>{included.map(rowEl)}</tbody>
          </table>
        </div>
      )}
      {included.length === 0 && <p className="comp-empty">No included comps in this set.</p>}
      {excluded.length > 0 && (
        <details className="excluded-details">
          <summary>
            <ChevronDown size={14} aria-hidden /> {excluded.length} excluded comp{excluded.length === 1 ? "" : "s"} — review or include
          </summary>
          <div className="table-wrap">
            <table className="comp-table comp-table--excluded">
              <tbody>{excluded.map(rowEl)}</tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

function CompStripView({ lot }: { lot: LotView }) {
  const ops = useContext(BoardOpsContext);
  const ev = lot.evidence;
  return (
    <section className="panel comp-strip" aria-label="Comparable evidence">
      <div className="panel__head">
        <span className="panel__kicker">
          <ShieldCheck size={14} aria-hidden /> Comparable evidence
        </span>
        <span className="panel__aside">Every row is included or excluded for a stated reason</span>
      </div>
      <CompTable
        title="Retail asks"
        subtitle="Same year · same trim · odometer ±15% · within 75 mi · outlier check. Labelled ASK, never treated as a sold price."
        rows={ev.asks}
        kind="ask"
        ops={ops}
      />
      <CompTable
        title="Ended bids"
        subtitle="Final bid present · same year and trim · damage class · odometer ±25% · Sun Belt state. Labelled ENDED BID unless sales history confirms sold."
        rows={ev.ended}
        kind="ended"
        ops={ops}
      />
    </section>
  );
}

const Board = defineComponent({
  name: "Board",
  description:
    "Single-lot underwriting screen. Pass in exact order: lot (the active LotView row), bid (from @Evaluate(activeRow, ...)), panel (AssumptionPanel ref), $bidSeen (reactive), $rev (reactive), actions (array of ActionButton refs, including the lock button), back (an action, usually @Set($activeLot, \"\")).",
  props: z.object({
    lot: z.any(),
    bid: z.any().optional(),
    panel: AssumptionPanel.ref,
    bidSeen: reactive(z.number()),
    rev: reactive(z.number()),
    actions: z.array(ActionButton.ref).optional(),
    back: action().optional(),
  }),
  component: function BoardView({ props, renderNode }) {
    const lot = props.lot as LotView | null | undefined;
    const bid = props.bid as BidNumbers | null | undefined;
    const ctx = useDesk();
    const triggerAction = useTriggerAction();
    const bidSeenField = useStateField("bidSeen", props.bidSeen);
    const revField = useStateField("rev", props.rev);
    const [seenDraft, setSeenDraft] = useState<string>("");

    const lotId = lot?.lotId ?? "";
    const activeSeen = lot ? Number(bidSeenField.value ?? lot.bidSeenOverrideCents ?? lot.currentBidCents) : 0;

    useEffect(() => {
      if (!lot) return;
      const nextSeen = lot.bidSeenOverrideCents ?? lot.currentBidCents;
      bidSeenField.setValue(nextSeen);
      setSeenDraft((nextSeen / 100).toFixed(2));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lotId]);

    useEffect(() => {
      if (lot) setSeenDraft((activeSeen / 100).toFixed(2));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSeen, lotId]);

    const ops: BoardOps = useMemo(
      () => ({
        toggleComp: (kind, compId) => {
          if (!lot) return;
          ctx.toggleComp(lot.lotId, kind, compId);
          revField.setValue(Number(revField.value ?? 0) + 1);
        },
        bumpRev: () => revField.setValue(Number(revField.value ?? 0) + 1),
        bidSeenValue: activeSeen,
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [lot?.lotId, activeSeen, revField.value, ctx],
    );

    const updateSeen = (raw: string) => {
      setSeenDraft(raw);
      const parsed = Number(raw.replace(/[^0-9.]/g, ""));
      if (!lot || !Number.isFinite(parsed) || parsed < 0) return;
      const cents = Math.round(parsed * 100);
      bidSeenField.setValue(cents);
      ctx.setBidSeen(lot.lotId, cents);
      revField.setValue(Number(revField.value ?? 0) + 1);
    };

    const back = () => {
      ctx.clearOverride();
      ctx.clearLockError();
      ctx.setWhatIf(false);
      triggerAction("Back to run sheet", undefined, props.back);
    };

    if (!lot) {
      return (
        <section className="board">
          <div className="panel board__loading">
            <RefreshCw size={18} className="spin" aria-hidden /> Loading lot evidence…
          </div>
        </section>
      );
    }

    const verdict = bid?.verdict ?? "PULLING";
    const hasCeiling = bid?.ceilingCents != null;
    const flags = bid?.flags ?? lot.flags ?? [];
    const seenAt = lot.bidSeenAt;
    const dirtyWhatIf = ctx.whatIf;

    return (
      <BoardOpsContext.Provider value={ops}>
        <section className="board" aria-label={`Lot ${lot.lotId} underwriting`}>
          <div className="board__topbar">
            <button type="button" className="btn btn--ghost btn--sm" onClick={back}>
              <ArrowLeft size={15} aria-hidden /> Run sheet
            </button>
            <div className="board__crumbs">
              <span>{lot.auction || "Copart"}</span>
              <span className="dot" aria-hidden />
              <span>Lot {lot.lotId}</span>
              <span className="dot" aria-hidden />
              <span>{lot.location || "Location pending"}</span>
            </div>
          </div>

          <header className="board__head">
            <div className="board__identity">
              <div className="eyebrow">
                <span className="eyebrow__line" aria-hidden /> Underwrite
              </div>
              <h2>{lot.vehicle}</h2>
              <div className="chips">
                {lot.damage && <span className="chip">{lot.damage}</span>}
                {lot.secondaryDamage && <span className="chip">{lot.secondaryDamage}</span>}
                {lot.titleBrand && <span className="chip">{lot.titleBrand} title</span>}
                {lot.runDrive && <span className="chip">{lot.runDrive}</span>}
                {lot.odometer != null && <span className="chip">{lot.odometer.toLocaleString("en-US")} mi</span>}
                {lot.vin && <span className="chip chip--mono">VIN {lot.vin}</span>}
              </div>
              <FlagChips flags={flags} />
            </div>
            <div className="board__verdict">
              <span className={stampClass(verdict)}>{verdict}</span>
              <div className="board__verdict-copy">
                {hasCeiling ? (
                  <>
                    <span className="num-label">Walk-away ceiling</span>
                    <strong className="board__ceiling">{usdFromCents(bid!.ceilingCents!, { precise: true })}</strong>
                    <span className="board__verdict-sub">{bid!.verdictReason}</span>
                  </>
                ) : (
                  <>
                    <strong className="board__ceiling board__ceiling--none">{bid?.verdict === "CHECK" ? "Held" : "No ceiling"}</strong>
                    <span className="board__verdict-sub">{bid?.verdictReason ?? "Evidence is incomplete."}</span>
                  </>
                )}
              </div>
            </div>
          </header>

          {dirtyWhatIf && (
            <div className="whatif-banner" role="status">
              <TriangleAlert size={15} aria-hidden />
              <span>
                <strong>What-if mode.</strong> You are exploring different assumptions. Nothing here can be locked or printed until you reset to policy or arm an override with a reason.
              </span>
            </div>
          )}

          <div className="board__grid">
            <div className="board__main">
              {bid ? <Waterfall lot={lot} bid={bid} /> : <div className="panel board__loading">Evaluating…</div>}
            </div>
            <aside className="board__side">
              <section className="panel bid-seen-panel" aria-label="Bid seen">
                <div className="panel__head">
                  <span className="panel__kicker">Bid seen</span>
                  <span className="pill pill--muted">Snapshot</span>
                </div>
                <div className="bid-seen-row">
                  <div className="bid-seen-input">
                    <span aria-hidden>$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={seenDraft}
                      onChange={(e) => updateSeen(e.target.value)}
                      aria-label="Bid seen in dollars"
                    />
                  </div>
                  <span className="bid-seen-time">as of {formatStamp(seenAt)}</span>
                </div>
                <p className="bid-seen-hint">
                  This is the bid observed when the lot was pulled. Update it with the bid you see at the yard — the verdict compares against this number, not a live feed.
                </p>
              </section>

              {renderNode(props.panel)}

              <section className="panel gate-panel" aria-label="Evidence gates">
                <div className="panel__head">
                  <span className="panel__kicker">
                    <ShieldCheck size={14} aria-hidden /> Evidence gate
                  </span>
                  <span className={`pill ${bid?.gatePassed ? "pill--ok" : "pill--warn"}`}>{bid?.gatePassed ? "Passed" : "Not met"}</span>
                </div>
                <ul className="gate-list">
                  <li className={bid && bid.askIncludedCount >= lot.policyMinAsks ? "ok" : "warn"}>
                    <span>Retail asks in band</span>
                    <strong>
                      {bid?.askIncludedCount ?? 0} / {lot.policyMinAsks}
                    </strong>
                  </li>
                  <li className={bid && bid.endedIncludedCount >= lot.policyMinEndedBids ? "ok" : "warn"}>
                    <span>Ended bids in band</span>
                    <strong>
                      {bid?.endedIncludedCount ?? 0} / {lot.policyMinEndedBids}
                    </strong>
                  </li>
                  <li className={lot.truckingCents != null ? "ok" : "warn"}>
                    <span>Transport estimate</span>
                    <strong>{lot.truckingCents != null ? usdFromCents(lot.truckingCents) : "Missing"}</strong>
                  </li>
                  <li className={lot.titleClass === "non-clean" ? "ok" : "warn"}>
                    <span>Fee profile fits title</span>
                    <strong>{lot.titleClass === "non-clean" ? "Salvage · secured" : lot.titleClass}</strong>
                  </li>
                </ul>
                <p className="gate-note">A point ceiling requires both minimums. If either is short, the tool holds: NO CEILING.</p>
              </section>

              <div className="basis-box">
                <span className="basis-box__label">Basis</span>
                <p>{bid?.basisLine ?? "Basis line appears when evidence resolves."}</p>
              </div>
            </aside>
          </div>

          <CompStripView lot={lot} />

          <div className="board__actions">
            <div className="board__actions-left">
              {hasCeiling ? renderNode(props.actions) : null}
              {ctx.lockError && (
                <div className="alert alert--danger" role="alert">
                  <CircleAlert size={15} aria-hidden /> {ctx.lockError}
                </div>
              )}
              {!hasCeiling && (
                <span className="actions-note">
                  <CircleAlert size={13} aria-hidden /> No ceiling can be locked for this lot while evidence is incomplete.
                </span>
              )}
            </div>
            <div className="board__actions-right">
              <span className="policy-chip">Policy v{lot.policyVersion} · committed</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={back}>
                Back to run sheet
              </button>
            </div>
          </div>
        </section>
      </BoardOpsContext.Provider>
    );
  },
});

// ---------------------------------------------------------------------------
// AuctionCard — phone-sized yard card after lock
// ---------------------------------------------------------------------------

const AuctionCard = defineComponent({
  name: "AuctionCard",
  description:
    "Phone-sized auction-day card shown after lock_bid succeeds. Props: lock (pass lock.data from the Mutation), back (action to return to the run sheet).",
  props: z.object({
    lock: z.any().optional(),
    back: action().optional(),
  }),
  component: function AuctionCardView({ props }) {
    const triggerAction = useTriggerAction();
    const ctx = useDesk();
    const [copied, setCopied] = useState(false);
    const card = props.lock as LockedCard | null | undefined;

    if (!card || typeof card !== "object" || !card.ceilingCents) {
      return (
        <section className="auction-card-wrap">
          <div className="panel board__loading">
            <RefreshCw size={18} className="spin" aria-hidden /> Verifying the ceiling on the server…
          </div>
        </section>
      );
    }

    const summary = [
      `BIDCEILING — AUCTION CARD`,
      `${card.vehicle} · Lot ${card.lotId}`,
      `MAX BID: ${usdFromCents(card.ceilingCents, { precise: true })}`,
      `Bid seen: ${usdFromCents(card.bidSeenCents)} · ${card.verdict}`,
      `STOP: next bid over ${usdFromCents(card.ceilingCents)} is a PASS.`,
      `Basis: ${card.basisLine}`,
      card.overrideReason ? `Override: ${card.overrideReason}` : "",
      `Locked ${formatStamp(card.lockedAt, { date: true })} · Policy v${card.policyVersion} · ${card.parity}`,
    ]
      .filter(Boolean)
      .join("\n");

    const copy = async () => {
      try {
        await navigator.clipboard.writeText(summary);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        setCopied(false);
      }
    };

    return (
      <section className="auction-card-wrap" aria-label="Auction card">
        <div className="auction-card-backdrop" aria-hidden />
        <div className="auction-card-layout">
          <div className="auction-card-copy">
            <div className="eyebrow">
              <span className="eyebrow__line" aria-hidden /> Locked on the server
            </div>
            <h2>Your yard card is ready.</h2>
            <p>
              The ceiling was recomputed on the server from the same rows, policy and exclusions. Keep this card open at the lane. When the next bid crosses the ceiling, stop.
            </p>
            <div className="lock-proof">
              <div>
                <Check size={15} aria-hidden /> <span>{card.parity}</span>
              </div>
              <div>
                <ShieldCheck size={15} aria-hidden /> <span>Locked {formatStamp(card.lockedAt, { date: true })}</span>
              </div>
              <div>
                <Lock size={15} aria-hidden /> <span>Policy v{card.policyVersion}</span>
              </div>
            </div>
            {card.overrideReason && (
              <div className="override-print">
                <TriangleAlert size={14} aria-hidden /> Override recorded: <strong>{card.overrideReason}</strong>
              </div>
            )}
            <div className="auction-card-actions">
              <button type="button" className="btn btn--ink" onClick={copy}>
                {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copied" : "Copy bid card"}
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => { ctx.clearOverride(); triggerAction("Back to run sheet", undefined, props.back); }}>
                <ArrowLeft size={15} aria-hidden /> Back to run sheet
              </button>
            </div>
          </div>

          <div className="phone-frame">
            <div className="phone-frame__top">
              <span>BidCeiling</span>
              <span className="phone-frame__dot" aria-hidden />
              <span>Yard card</span>
            </div>
            <div className="phone-card">
              <div className="phone-card__kicker">
                <span>{card.lotId}</span>
                <span className={`stamp ${card.verdict === "BID" ? "stamp--bid" : "stamp--pass"}`}>{card.verdict}</span>
              </div>
              <h3>{card.vehicle}</h3>
              <div className="phone-card__ceiling">
                <span>MAX BID</span>
                <strong>{usdFromCents(card.ceilingCents, { precise: true })}</strong>
              </div>
              <div className="phone-card__stop">
                <span>STOP RULE</span>
                <p>
                  Next bid over <strong>{usdFromCents(card.ceilingCents)}</strong> is a PASS.
                </p>
              </div>
              <div className="phone-card__grid">
                <div>
                  <span>Bid seen</span>
                  <strong>{usdFromCents(card.bidSeenCents)}</strong>
                </div>
                <div>
                  <span>Anchor</span>
                  <strong>{card.anchorUsed === "ask" ? "Ask" : "Clearing"}</strong>
                </div>
                <div>
                  <span>Excluded</span>
                  <strong>{(card.excludedAskIds?.length ?? 0) + (card.excludedEndedIds?.length ?? 0)} comps</strong>
                </div>
                <div>
                  <span>Locked</span>
                  <strong>{formatStamp(card.lockedAt)}</strong>
                </div>
              </div>
              <div className="phone-card__basis">
                <span>Basis</span>
                <p>{card.basisLine}</p>
              </div>
              {card.overrideReason && (
                <div className="phone-card__override">
                  <span>Policy override</span>
                  <p>{card.overrideReason}</p>
                </div>
              )}
              <div className="phone-card__foot">
                <span>{card.feeProfileLabel}</span>
              </div>
            </div>
            <div className="phone-frame__bottom" aria-hidden />
          </div>
        </div>
      </section>
    );
  },
});

// ---------------------------------------------------------------------------
// Custom functions used by the generated program
// ---------------------------------------------------------------------------

const evaluateFn = defineFunction({
  name: "Evaluate",
  description:
    "Computes the full BidNumbers object for one LotView. Params: lot (LotView or null), marginPct (number), reconDollars (number), titleHaircutPct (number), negHaircutPct (number), optional bidSeenCents (number; omit or 0 to use the lot's bid seen). Returns null when lot is null.",
  params: z.object({
    lot: z.any(),
    marginPct: z.number(),
    reconDollars: z.number(),
    titleHaircutPct: z.number(),
    negHaircutPct: z.number(),
    bidSeenCents: z.number().optional(),
  }),
  returns: z.any(),
  fn: ({ lot, marginPct, reconDollars, titleHaircutPct, negHaircutPct, bidSeenCents }) => {
    if (!lot || typeof lot !== "object" || !(lot as LotView).evidence) return null;
    const view = lot as LotView;
    return evaluateLot(view, {
      marginPct,
      reconDollars,
      titleHaircutPct,
      negHaircutPct,
      bidSeenCents: bidSeenCents && bidSeenCents > 0 ? bidSeenCents : null,
    });
  },
});

const runTotalsFn = defineFunction({
  name: "RunTotals",
  description:
    "Computes the run-sheet totals object from lots.rows and the four reactive policy variables: rows (array), marginPct (number), reconDollars (number), titleHaircutPct (number), negHaircutPct (number).",
  params: z.object({
    rows: z.any(),
    marginPct: z.number(),
    reconDollars: z.number(),
    titleHaircutPct: z.number(),
    negHaircutPct: z.number(),
  }),
  returns: z.any(),
  fn: ({ rows, marginPct, reconDollars, titleHaircutPct, negHaircutPct }) => {
    const list = Array.isArray(rows) ? (rows as LotView[]) : [];
    if (!list.length) {
      const empty: RunTotals = {
        lotCount: 0,
        bidCount: 0,
        passCount: 0,
        checkCount: 0,
        noCeilingCount: 0,
        ceilingTotalCents: 0,
        headroomTotalCents: 0,
        cashCapCents: 0,
        overCapCents: 0,
        flaggedCount: 0,
        lockedCount: 0,
      };
      return empty;
    }
    const first = list[0];
    const policy: EffectivePolicy = {
      cashCapDollars: first.policyCashCapCents / 100,
      marginPct,
      reconDollars,
      titleHaircutPct,
      negHaircutPct,
      edgeDollars: first.policyEdgeCents / 100,
      titleFeeDollars: first.policyTitleFeeCents / 100,
      minEndedBids: first.policyMinEndedBids,
      minAsks: first.policyMinAsks,
      version: first.policyVersion,
    };
    return computeRunTotals(list, policy);
  },
});

const findLotFn = defineFunction({
  name: "FindLot",
  description: "Returns the LotView row whose lotId matches the id, or null. Params: rows (array), lotId (string).",
  params: z.object({
    rows: z.any(),
    lotId: z.string(),
  }),
  returns: z.any(),
  fn: ({ rows, lotId }) => {
    if (!Array.isArray(rows)) return null;
    const wanted = String(lotId ?? "").replace(/^[01]-/, "");
    const hit = (rows as LotView[]).find((r) => String(r.lotId).replace(/^[01]-/, "") === wanted || r.lotId === lotId);
    return hit ?? null;
  },
});

const moneyFn = defineFunction({
  name: "Money",
  description: "Formats a number of cents as USD. Param: cents (number).",
  params: z.object({ cents: z.number() }),
  returns: z.string(),
  fn: ({ cents }) => usdFromCents(cents, { precise: true }),
});

// ---------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------

export const library = createLibrary({
  root: "BidDesk",
  components: [BidDesk, LotCard, Board, AssumptionPanel, ActionButton, AuctionCard],
  functions: [evaluateFn, runTotalsFn, findLotFn, moneyFn],
});

export default library;

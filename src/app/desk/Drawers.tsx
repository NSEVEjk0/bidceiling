"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  CircleAlert,
  Code2,
  Copy,
  Database,
  ExternalLink,
  Info,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { DEFAULT_POLICY, POLICY_BOUNDS } from "@/lib/bid-math";
import { FEE_PROFILE_LABEL, feeScheduleDisclosure } from "@/lib/fees";
import { formatDateTime, formatStamp, usdFromCents } from "@/lib/format";
import type { AuditResult, Policy, RunMeta } from "@/lib/types";

function Drawer({ title, kicker, icon, onClose, children }: { title: string; kicker: string; icon: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="drawer-backdrop" aria-label="Close panel" onClick={onClose} />
      <aside className="drawer">
        <header className="drawer__head">
          <div>
            <div className="drawer__kicker">
              {icon} {kicker}
            </div>
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="drawer__body">{children}</div>
      </aside>
    </div>
  );
}

export function ProgramDrawer({
  program,
  audit,
  streaming,
  model,
  fallback,
  parseErrors,
  onClose,
}: {
  program: string;
  audit: AuditResult | null;
  streaming: boolean;
  model: string;
  fallback: boolean;
  parseErrors: string[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(program);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const clean = !streaming && audit?.ok;
  return (
    <Drawer title="Interface program" kicker="OpenUI Lang · live" icon={<Code2 size={14} aria-hidden />} onClose={onClose}>
      <div className="drawer-summary">
        <div className={`audit-pill ${clean ? "audit-pill--ok" : streaming ? "audit-pill--live" : "audit-pill--warn"}`}>
          {streaming ? <RefreshCw size={13} className="spin" aria-hidden /> : clean ? <Check size={13} aria-hidden /> : <CircleAlert size={13} aria-hidden />}
          {streaming ? "Composing" : clean ? "Audit clean" : fallback ? "Standard layout" : "Needs attention"}
        </div>
        <span className="drawer-summary__meta">{fallback ? "Deterministic fallback program" : `Model · ${model}`}</span>
      </div>

      {audit && (
        <div className="audit-grid">
          <div className="audit-tile">
            <span>Data literals</span>
            <strong>{audit.priceLiterals}</strong>
            <em>prices, fees, comps</em>
          </div>
          <div className="audit-tile">
            <span>Statements</span>
            <strong>{audit.statementCount}</strong>
            <em>OpenUI Lang lines</em>
          </div>
          <div className="audit-tile">
            <span>Tools wired</span>
            <strong>{audit.queries.length + audit.mutations.length}</strong>
            <em>
              {audit.queries.join(", ")}
              {audit.mutations.length ? ` · ${audit.mutations.join(", ")}` : ""}
            </em>
          </div>
          <div className="audit-tile">
            <span>Reactive variables</span>
            <strong>{audit.vars.length}</strong>
            <em>policy, lot, revision</em>
          </div>
        </div>
      )}

      {audit && audit.errors.length > 0 && (
        <div className="alert alert--danger">
          <CircleAlert size={15} aria-hidden />
          <div>
            <strong>Audit findings</strong>
            <ul>
              {audit.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {parseErrors.length > 0 && !streaming && (!audit || !audit.errors.length) && (
        <div className="alert alert--warn">
          <CircleAlert size={15} aria-hidden />
          <div>
            <strong>Parser notes</strong>
            <ul>
              {parseErrors.slice(0, 5).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="code-card">
        <div className="code-card__head">
          <span>
            <Code2 size={14} aria-hidden /> program.openui
          </span>
          <button type="button" className="btn btn--ghost btn--xs" onClick={copy}>
            {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="code-view" aria-label="OpenUI Lang program">
          <code>{program || "$vars = …"}</code>
          {streaming && <span className="code-cursor" aria-hidden />}
        </pre>
      </div>

      <div className="drawer-note">
        <Info size={14} aria-hidden />
        <p>
          The model writes layout, reactive variables, the <code>run_list</code> Query, the <code>lock_bid</code> Mutation and component wiring. It does not
          write a lot fact, comp price, fee or ceiling. Every dollar comes from custom functions reading query rows. The server audits each program for zero
          data-like literals before it is trusted.
        </p>
      </div>
    </Drawer>
  );
}

export function ProvenanceDrawer({
  meta,
  audit,
  policy,
  model,
  fallback,
  onClose,
}: {
  meta: RunMeta | null;
  audit: AuditResult | null;
  policy: Policy;
  model: string;
  fallback: boolean;
  onClose: () => void;
}) {
  const live = meta?.dataSource === "live";
  const calls = meta?.calls ?? [];
  return (
    <Drawer title="Data & provenance" kicker="Evidence ledger" icon={<Database size={14} aria-hidden />} onClose={onClose}>
      <div className="prov-hero">
        <div>
          <span className="num-label">Data source</span>
          <strong>{live ? "Live via Monid" : "Preview dataset"}</strong>
          <em>{live ? "Bid.Cars + Carfax" : "Bundled sample rows — no live spend"}</em>
        </div>
        <div>
          <span className="num-label">Calls</span>
          <strong>
            {calls.filter((c) => c.ok).length}/{calls.length || 0}
          </strong>
          <em>{calls.filter((c) => c.cached).length} cached</em>
        </div>
        <div>
          <span className="num-label">Spend</span>
          <strong>{live ? usdFromCents(Math.round((meta?.spendUsd ?? 0) * 100), { precise: true }) : "$0.00"}</strong>
          <em>{live ? "Actual billed" : "Preview · not billed"}</em>
        </div>
        <div>
          <span className="num-label">Fetched</span>
          <strong>{formatStamp(meta?.fetchedAt, { date: true })}</strong>
          <em>Snapshot time</em>
        </div>
      </div>

      <section className="drawer-section">
        <h3>Provider calls</h3>
        {calls.length === 0 ? (
          <p className="muted">No calls recorded for this run yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="prov-table">
              <thead>
                <tr>
                  <th>Provider · endpoint</th>
                  <th>Purpose</th>
                  <th>Rows</th>
                  <th>Cost</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {calls.map((c, i) => (
                  <tr key={`${c.endpoint}-${c.purpose}-${i}`}>
                    <td>
                      <strong>{c.provider}</strong>
                      <code>{c.endpoint}</code>
                      <em>{formatStamp(c.fetchedAt)}</em>
                    </td>
                    <td>{c.purpose}</td>
                    <td>{c.rows}</td>
                    <td>{c.preview ? "sample" : c.cached ? "cached" : usdFromCents(Math.round(c.priceUsd * 100), { precise: true })}</td>
                    <td>
                      {c.ok ? (
                        <span className="pill pill--ok">
                          <Check size={11} aria-hidden /> ok
                        </span>
                      ) : (
                        <span className="pill pill--danger" title={c.error}>
                          failed
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="drawer-section">
        <h3>Snapshot seal &amp; parity</h3>
        <div className="seal-box">
          <ShieldCheck size={18} aria-hidden />
          <div>
            <strong>Sealed when pulled</strong>
            <p>
              Each lot row and comparable set carries a server HMAC signature. Locking verifies that seal, recomputes medians, fees and the walk-away ceiling
              from the same rows, and refuses any mismatch larger than one cent.
            </p>
          </div>
        </div>
      </section>

      <section className="drawer-section">
        <h3>Run policy · v{policy.version}</h3>
        <dl className="detail-grid">
          <div><dt>Target margin</dt><dd>{policy.marginPct}%</dd></div>
          <div><dt>Recon reserve</dt><dd>{usdFromCents(Math.round(policy.reconDollars * 100))}</dd></div>
          <div><dt>Title haircut</dt><dd>{policy.titleHaircutPct}%</dd></div>
          <div><dt>Negotiation haircut</dt><dd>{policy.negHaircutPct}%</dd></div>
          <div><dt>Value-add edge</dt><dd>{usdFromCents(Math.round(policy.edgeDollars * 100))}</dd></div>
          <div><dt>Cash cap</dt><dd>{usdFromCents(Math.round(policy.cashCapDollars * 100))}</dd></div>
          <div><dt>ZIP</dt><dd>{policy.zip}</dd></div>
          <div><dt>Title fulfillment</dt><dd>{usdFromCents(Math.round(policy.titleFeeDollars * 100))}</dd></div>
          <div><dt>Evidence gates</dt><dd>{policy.minAsks} asks · {policy.minEndedBids} ended</dd></div>
        </dl>
      </section>

      <section className="drawer-section">
        <h3>Interface program</h3>
        <dl className="detail-grid">
          <div><dt>Source</dt><dd>{fallback ? "Deterministic fallback" : `Model · ${model}`}</dd></div>
          <div><dt>Audit</dt><dd>{audit?.ok ? "Clean" : audit ? "Issues" : "Pending"}</dd></div>
          <div><dt>Data literals</dt><dd>{audit?.priceLiterals ?? "—"}</dd></div>
          <div><dt>Statements</dt><dd>{audit?.statementCount ?? "—"}</dd></div>
        </dl>
      </section>

      <section className="drawer-section">
        <h3>Fee profile</h3>
        <p className="fee-profile-label">{FEE_PROFILE_LABEL}</p>
        <ul className="fee-disclosure">
          {feeScheduleDisclosure().map((row) => (
            <li key={row.label}>
              <strong>{row.label}</strong>
              <span>{row.detail}</span>
            </li>
          ))}
        </ul>
        <a className="text-link" href="/docs#data">
          Read the data &amp; fee notes <ExternalLink size={12} aria-hidden />
        </a>
      </section>

      <p className="drawer-fine">
        Decision support only. Verify recon, title and the final invoice with the auction. Not affiliated with Copart, IAAI, Carfax or Bid.Cars. Run metadata
        captured {meta ? formatDateTime(meta.createdAt) : "—"}.
      </p>
    </Drawer>
  );
}

export function PolicyDrawer({
  policy,
  activeRunPolicyVersion,
  onSave,
  onClose,
}: {
  policy: Policy;
  activeRunPolicyVersion: number | null;
  onSave: (next: Policy) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Policy>(policy);
  const [error, setError] = useState("");
  const setNum = (key: keyof Policy, value: string, min: number, max: number) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setDraft((d) => ({ ...d, [key]: Math.min(max, Math.max(min, n)) }));
  };
  const save = () => {
    if (!/^\d{5}$/.test(draft.zip)) {
      setError("Enter a five-digit ZIP code for retail comps.");
      return;
    }
    setError("");
    onSave({ ...draft, version: policy.version + 1, updatedAt: new Date().toISOString() });
  };
  const reset = () => {
    setDraft({ ...DEFAULT_POLICY, version: policy.version + 1, updatedAt: new Date().toISOString() });
    setError("");
  };

  return (
    <Drawer title="Workspace policy" kicker="Committed assumptions" icon={<SlidersHorizontal size={14} aria-hidden />} onClose={onClose}>
      <div className="drawer-note">
        <Info size={14} aria-hidden />
        <p>
          Policy is what you commit to before a run. Saving creates <strong>policy v{policy.version + 1}</strong> for new runs
          {activeRunPolicyVersion != null ? `; the open run keeps its v${activeRunPolicyVersion} snapshot.` : "."} Inside a lot, changing assumptions turns the
          screen into What-if, which cannot lock without a recorded override reason.
        </p>
      </div>

      <div className="policy-form">
        <fieldset>
          <legend>Margin &amp; reserves</legend>
          <label className="field">
            <span>Target margin <em>{draft.marginPct}%</em></span>
            <input type="range" min={POLICY_BOUNDS.marginPct.min} max={POLICY_BOUNDS.marginPct.max} step={1} value={draft.marginPct} onChange={(e) => setNum("marginPct", e.target.value, POLICY_BOUNDS.marginPct.min, POLICY_BOUNDS.marginPct.max)} />
          </label>
          <label className="field">
            <span>Recon reserve <em>{usdFromCents(Math.round(draft.reconDollars * 100))}</em></span>
            <input type="range" min={0} max={12000} step={100} value={draft.reconDollars} onChange={(e) => setNum("reconDollars", e.target.value, 0, 12000)} />
          </label>
          <label className="field">
            <span>Value-add edge over clearing <em>{usdFromCents(Math.round(draft.edgeDollars * 100))}</em></span>
            <input type="range" min={0} max={16000} step={250} value={draft.edgeDollars} onChange={(e) => setNum("edgeDollars", e.target.value, 0, 16000)} />
            <small>The retail value your shop adds over a wholesale clearing buyer. Used in the clearing anchor.</small>
          </label>
        </fieldset>

        <fieldset>
          <legend>Exit haircuts</legend>
          <label className="field">
            <span>Title haircut <em>{draft.titleHaircutPct}%</em></span>
            <input type="range" min={POLICY_BOUNDS.titleHaircutPct.min} max={POLICY_BOUNDS.titleHaircutPct.max} step={1} value={draft.titleHaircutPct} onChange={(e) => setNum("titleHaircutPct", e.target.value, POLICY_BOUNDS.titleHaircutPct.min, POLICY_BOUNDS.titleHaircutPct.max)} />
          </label>
          <label className="field">
            <span>Negotiation haircut <em>{draft.negHaircutPct}%</em></span>
            <input type="range" min={POLICY_BOUNDS.negHaircutPct.min} max={POLICY_BOUNDS.negHaircutPct.max} step={1} value={draft.negHaircutPct} onChange={(e) => setNum("negHaircutPct", e.target.value, POLICY_BOUNDS.negHaircutPct.min, POLICY_BOUNDS.negHaircutPct.max)} />
          </label>
        </fieldset>

        <fieldset>
          <legend>Run defaults &amp; fees</legend>
          <div className="field-row">
            <label className="field">
              <span>Default cash cap</span>
              <div className="input-prefix">
                <span>$</span>
                <input type="number" min={0} max={500000} step={500} value={draft.cashCapDollars} onChange={(e) => setNum("cashCapDollars", e.target.value, 0, 500000)} />
              </div>
            </label>
            <label className="field">
              <span>Default ZIP</span>
              <input type="text" inputMode="numeric" maxLength={5} value={draft.zip} onChange={(e) => setDraft((d) => ({ ...d, zip: e.target.value.replace(/\D/g, "").slice(0, 5) }))} />
            </label>
            <label className="field">
              <span>Title fulfillment allowance</span>
              <div className="input-prefix">
                <span>$</span>
                <input type="number" min={0} max={500} step={5} value={draft.titleFeeDollars} onChange={(e) => setNum("titleFeeDollars", e.target.value, 0, 500)} />
              </div>
            </label>
          </div>
        </fieldset>
      </div>

      {error && (
        <div className="alert alert--danger">
          <CircleAlert size={15} aria-hidden /> {error}
        </div>
      )}

      <div className="policy-form__foot">
        <p>
          Fee profile: <strong>{FEE_PROFILE_LABEL}</strong>. Evidence gates stay fixed at {DEFAULT_POLICY.minAsks} in-band asks and {DEFAULT_POLICY.minEndedBids} in-band ended bids.{" "}
          <a href="/docs#data" className="text-link">Fee notes</a>
        </p>
        <div className="policy-form__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={reset}>
            Reset defaults
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn--ink btn--sm" onClick={save}>
            <Lock size={14} aria-hidden /> Save policy v{policy.version + 1}
          </button>
        </div>
      </div>
    </Drawer>
  );
}

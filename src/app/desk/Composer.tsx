"use client";

import { useRef } from "react";
import { ArrowRight, Check, CircleAlert, FileText, Info, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import type { Policy } from "@/lib/types";
import { usdFromCents } from "@/lib/format";
import { PREVIEW_LOT_IDS } from "@/lib/parse-brief";

export const SAMPLE_BRIEF = "Wednesday Atlanta run\n84123456, 84900211, 85541007\n$18,000 cash cap · 28% margin · ZIP 30301";
export const SINGLE_BRIEF = "Friday Camry re-check\n84123456\n$9,000 cash cap · 30% margin · ZIP 30301";

interface ComposerProps {
  brief: string;
  policy: Policy;
  dataSource: "live" | "preview" | null;
  building: boolean;
  stage: string;
  error: string;
  onBriefChange: (brief: string) => void;
  onBuild: (brief: string) => void;
  onEditPolicy: () => void;
}

export function Composer({ brief, policy, dataSource, building, stage, error, onBriefChange, onBuild, onEditPolicy }: ComposerProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const preview = dataSource !== "live";
  const submit = () => {
    if (building) return;
    onBuild(brief);
  };

  return (
    <div className="composer-view">
      <div className="composer-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow__line" aria-hidden /> New run
          </div>
          <h1>Build a bid sheet.</h1>
          <p>
            Paste a run list. BidCeiling pulls lot facts, ended bids and same-trim asks, then composes a walk-away ceiling for every lot against your committed
            policy.
          </p>
        </div>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onEditPolicy}>
          <SlidersHorizontal size={15} aria-hidden /> Policy v{policy.version}
        </button>
      </div>

      {error && (
        <div className="alert alert--danger" role="alert">
          <CircleAlert size={16} aria-hidden />
          <div>
            <strong>The sheet could not be built.</strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      <div className="composer-grid">
        <section className="composer-card">
          <div className="composer-card__head">
            <label htmlFor="run-brief" className="composer-card__title">
              <FileText size={16} aria-hidden /> Run brief
            </label>
            <div className="sample-chips">
              <button
                type="button"
                className={`chip-button ${brief === SAMPLE_BRIEF ? "is-active" : ""}`}
                onClick={() => {
                  onBriefChange(SAMPLE_BRIEF);
                  areaRef.current?.focus();
                }}
              >
                Wednesday Atlanta run · 3 lots
              </button>
              <button
                type="button"
                className={`chip-button ${brief === SINGLE_BRIEF ? "is-active" : ""}`}
                onClick={() => {
                  onBriefChange(SINGLE_BRIEF);
                  areaRef.current?.focus();
                }}
              >
                Single Camry re-check
              </button>
            </div>
          </div>

          <textarea
            id="run-brief"
            ref={areaRef}
            className="brief-input"
            rows={6}
            value={brief}
            onChange={(e) => onBriefChange(e.target.value)}
            spellCheck={false}
            placeholder={"Wednesday Atlanta run\n84123456, 84900211, 85541007\n$18,000 cash cap · 28% margin · ZIP 30301"}
            aria-describedby="brief-help"
          />
          <p id="brief-help" className="composer-card__help">
            Include one lot number per line or comma-separated (6–9 digits; <code>1-</code> or <code>0-</code> prefixes accepted), plus cash cap, target margin and
            ZIP. Anything you omit uses the workspace policy.
          </p>

          <div className="policy-strip">
            <div className="policy-strip__head">
              <span>
                <ShieldCheck size={15} aria-hidden /> Policy v{policy.version} · committed
              </span>
              <button type="button" className="link-button" onClick={onEditPolicy}>
                Edit policy
              </button>
            </div>
            <dl className="policy-strip__grid">
              <div>
                <dt>Target margin</dt>
                <dd>{policy.marginPct}%</dd>
              </div>
              <div>
                <dt>Recon reserve</dt>
                <dd>{usdFromCents(Math.round(policy.reconDollars * 100))}</dd>
              </div>
              <div>
                <dt>Title haircut</dt>
                <dd>{policy.titleHaircutPct}%</dd>
              </div>
              <div>
                <dt>Negotiation</dt>
                <dd>{policy.negHaircutPct}%</dd>
              </div>
              <div>
                <dt>Value-add edge</dt>
                <dd>{usdFromCents(Math.round(policy.edgeDollars * 100))}</dd>
              </div>
              <div>
                <dt>Default ZIP</dt>
                <dd>{policy.zip}</dd>
              </div>
            </dl>
          </div>

          <div className="composer-actions">
            <button type="button" className="btn btn--ink btn--lg" onClick={submit} disabled={building || !brief.trim()}>
              {building ? <RefreshCw size={17} className="spin" aria-hidden /> : null}
              {building ? stage || "Building bid sheet…" : "Build bid sheet"}
              {!building && <ArrowRight size={17} aria-hidden />}
            </button>
            <span className="composer-actions__note">
              {preview ? "Preview workspace · sample lots and comps" : "Live data via Monid · Bid.Cars + Carfax"}
            </span>
          </div>
        </section>

        <aside className="composer-side">
          <section className="side-card">
            <h3>What happens next</h3>
            <ol className="next-steps">
              <li>
                <span>1</span>
                <div>
                  <strong>Pull the evidence</strong>
                  <p>Lot facts, ended bids and same-trim asks land with provider, fetch time and cost.</p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Compose the sheet</strong>
                  <p>OpenUI writes the run sheet, underwriting board and yard card for this run.</p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>Underwrite one lot</strong>
                  <p>Two anchors, lower wins. Exclude a bad comp; watch the ceiling move without a model call.</p>
                </div>
              </li>
              <li>
                <span>4</span>
                <div>
                  <strong>Lock the walk-away</strong>
                  <p>Policy locks; What-if does not. The server re-derives the ceiling before issuing a yard card.</p>
                </div>
              </li>
            </ol>
          </section>

          {preview ? (
            <section className="side-card side-card--notice">
              <div className="side-card__notice-head">
                <Info size={15} aria-hidden /> Preview workspace
              </div>
              <p>
                This deployment is running the bundled sample dataset. Use the sample lots{" "}
                <code>{PREVIEW_LOT_IDS.join(", ")}</code> to explore the full workflow. Live Bid.Cars and Carfax runs activate when the server has a Monid key.
              </p>
              <a href="/docs#data" className="text-link">
                Data &amp; fee profile <ArrowRight size={13} aria-hidden />
              </a>
            </section>
          ) : (
            <section className="side-card side-card--notice">
              <div className="side-card__notice-head">
                <Check size={15} aria-hidden /> Live market data
              </div>
              <p>Bid.Cars lot facts, ended bids and similar lots plus Carfax retail asks route through Monid. A typical three-lot sheet costs about $0.15.</p>
            </section>
          )}

          <section className="side-card side-card--quiet">
            <h3>Local workspace</h3>
            <p>No account needed. Your runs and policy save in this browser, and nothing is sent anywhere except the server routes that build the sheet.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

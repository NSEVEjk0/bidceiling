"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, RefreshCw } from "lucide-react";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";

interface Health {
  ok: boolean;
  service: string;
  version: string;
  dataSource: "live" | "preview";
  monidConfigured: boolean;
  llmConfigured: boolean;
  model: string;
  time: string;
}

export default function StatusPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function check() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error(`Health check returned ${res.status}`);
      setHealth((await res.json()) as Health);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Health check failed");
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void check();
  }, []);

  const ok = !!health?.ok;
  return (
    <>
      <SiteNav />
      <main className="page-main">
        <header className="page-hero">
          <div className="container">
            <div className="eyebrow">
              <span className="eyebrow__line" aria-hidden /> System status
            </div>
            <h1>{loading ? "Checking systems…" : ok ? "All systems operational." : "Service status unavailable."}</h1>
            <p className="page-hero__lede">
              Live view of the application, interface compiler, data gateway configuration and snapshot lock service.
            </p>
            <p className="page-hero__meta">
              {health ? `Checked ${new Date(health.time).toLocaleString("en-US", { hour12: false, timeZone: "UTC" })} UTC · v${health.version}` : error || "Contacting the service…"}
            </p>
          </div>
        </header>
        <div className="container page-body">
          <div className="status-grid">
            <article className="status-card">
              <div className="status-card__head">
                <span>Web application</span>
                <span className={`pill ${ok ? "pill--ok" : "pill--danger"}`}>{ok ? <Check size={12} aria-hidden /> : <CircleAlert size={12} aria-hidden />} {ok ? "Operational" : "Unavailable"}</span>
              </div>
              <p>The desk, run builder, sealing and lock routes are served from the same deployment.</p>
            </article>
            <article className="status-card">
              <div className="status-card__head">
                <span>Interface compiler</span>
                <span className={`pill ${health?.llmConfigured ? "pill--ok" : "pill--warn"}`}>
                  {health?.llmConfigured ? <Check size={12} aria-hidden /> : <CircleAlert size={12} aria-hidden />}
                  {health?.llmConfigured ? "Configured" : "Standard layout fallback"}
                </span>
              </div>
              <p>
                {health?.llmConfigured
                  ? `Composing OpenUI Lang with ${health.model}. If a generation fails or fails audit, the standard layout is used.`
                  : "No model key is configured on this deployment. Runs use the standard deterministic layout and remain fully operable."}
              </p>
            </article>
            <article className="status-card">
              <div className="status-card__head">
                <span>Market data gateway</span>
                <span className={`pill ${health?.monidConfigured ? "pill--ok" : "pill--warn"}`}>
                  {health?.monidConfigured ? <Check size={12} aria-hidden /> : <CircleAlert size={12} aria-hidden />}
                  {health?.monidConfigured ? "Live configured" : "Preview dataset"}
                </span>
              </div>
              <p>
                {health?.monidConfigured
                  ? "Live runs fetch Bid.Cars and Carfax rows through Monid with per-call caps, caching and provenance."
                  : "This deployment is running the bundled preview dataset. Live runs activate when a Monid key is configured. Preview rows are labelled everywhere."}
              </p>
            </article>
            <article className="status-card">
              <div className="status-card__head">
                <span>Snapshot lock &amp; parity</span>
                <span className={`pill ${ok ? "pill--ok" : "pill--danger"}`}>{ok ? <Check size={12} aria-hidden /> : <CircleAlert size={12} aria-hidden />} {ok ? "Operational" : "Unavailable"}</span>
              </div>
              <p>HMAC snapshot verification and independent ceiling recomputation run on every lock request.</p>
            </article>
          </div>
          <div className="status-refresh">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void check()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "spin" : ""} aria-hidden /> {loading ? "Checking…" : "Refresh status"}
            </button>
            <span>
              Public machine-readable status: <a href="/api/health">/api/health</a>
            </span>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

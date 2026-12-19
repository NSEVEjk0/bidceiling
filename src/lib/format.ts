import type { Cents } from "./types";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 2 });
const usdWhole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function usdFromCents(cents: Cents, opts: { precise?: boolean } = {}): string {
  const value = cents / 100;
  if (opts.precise) return usd.format(value);
  if (Math.abs(cents % 100) < 0.5) return usdWhole.format(Math.round(value));
  return usd.format(value);
}

export function signedUsdFromCents(cents: Cents, opts: { precise?: boolean } = {}): string {
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  return sign + usdFromCents(Math.abs(cents), opts);
}

export function usdCompactFromCents(cents: Cents): string {
  const d = cents / 100;
  if (Math.abs(d) >= 1000) return `$${oneDecimal.format(d / 1000)}k`;
  return usdWhole.format(d);
}

export function dollarsFromCents(cents: Cents): number {
  return Math.round(cents) / 100;
}

export function centsFromDollars(value: number | string): Cents {
  const n = typeof value === "string" ? Number(value.replace(/[^0-9.-]/g, "")) : value;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function miles(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${whole.format(Math.round(value))} mi`;
}

export function pct(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatStamp(iso: string | null | undefined, opts: { date?: boolean } = {}): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const time = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  if (opts.date) {
    const d = date.toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" });
    return `${d} · ${time} UTC`;
  }
  return `${time} UTC`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }) + " UTC";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function titleCase(value: string): string {
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function initials(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

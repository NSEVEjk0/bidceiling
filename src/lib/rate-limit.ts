const globalStore = globalThis as unknown as {
  __bidceilingRate?: Map<string, number[]>;
  __bidceilingDaily?: { day: string; liveRuns: number };
};

function store(): Map<string, number[]> {
  return (globalStore.__bidceilingRate ??= new Map());
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  const ip = fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return ip;
}

export function checkRate(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const map = store();
  const hits = (map.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    const retry = Math.ceil((windowMs - (now - hits[0])) / 1000);
    map.set(key, hits);
    return { ok: false, retryAfterSec: Math.max(1, retry) };
  }
  hits.push(now);
  map.set(key, hits);
  return { ok: true, retryAfterSec: 0 };
}

export function checkDailyLiveBudget(limit: number): { ok: boolean; used: number; remaining: number } {
  const day = today();
  const d = (globalStore.__bidceilingDaily ??= { day, liveRuns: 0 });
  if (d.day !== day) {
    d.day = day;
    d.liveRuns = 0;
  }
  if (d.liveRuns >= limit) return { ok: false, used: d.liveRuns, remaining: 0 };
  return { ok: true, used: d.liveRuns, remaining: limit - d.liveRuns };
}

export function recordLiveRun(): void {
  const day = today();
  const d = (globalStore.__bidceilingDaily ??= { day, liveRuns: 0 });
  if (d.day !== day) {
    d.day = day;
    d.liveRuns = 0;
  }
  d.liveRuns += 1;
}

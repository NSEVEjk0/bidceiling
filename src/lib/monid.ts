import { createHash } from "node:crypto";
import type { RawComp } from "./comp-selection";
import { stripLotPrefix } from "./parse-brief";
import type { LotFacts, LotFixture, ParsedBrief, Policy, ProvenanceCall, ProvenanceRef } from "./types";
import { RunError } from "./errors";

const DEFAULT_BASE = "https://api.monid.ai";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CALL_MS = 16000;

export class MonidError extends Error {
  status: number;
  code: string;
  providerStatus?: number;
  constructor(message: string, status = 502, code = "MONID_ERROR", providerStatus?: number) {
    super(message);
    this.name = "MonidError";
    this.status = status;
    this.code = code;
    this.providerStatus = providerStatus;
  }
}

interface CacheEntry {
  savedAt: number;
  output: unknown;
  priceUsd: number;
  fetchedAt: string;
}

const globalStore = globalThis as unknown as {
  __bidceilingMonidCache?: Map<string, CacheEntry>;
  __bidceilingMonidInflight?: Map<string, Promise<MonidResult>>;
  __bidceilingMonidStyle?: Map<string, string>;
};
const cache = (globalStore.__bidceilingMonidCache ??= new Map<string, CacheEntry>());
const inflight = (globalStore.__bidceilingMonidInflight ??= new Map<string, Promise<MonidResult>>());
const styleCache = (globalStore.__bidceilingMonidStyle ??= new Map<string, string>());

export interface MonidResult {
  output: unknown;
  priceUsd: number;
  fetchedAt: string;
  cached: boolean;
  rawStatus: string;
  style: string;
}

function baseUrl(): string {
  return (process.env.MONID_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
}

function apiKey(): string {
  const key = process.env.MONID_API_KEY;
  if (!key) throw new MonidError("MONID_API_KEY is not configured", 503, "MONID_NOT_CONFIGURED");
  return key;
}

function cacheKey(provider: string, endpoint: string, input: unknown): string {
  return createHash("sha256").update(JSON.stringify([provider, endpoint, input])).digest("hex");
}

type EnvelopeStyle = "queryParams" | "body" | "flat";

function envelopeCandidates(provider: string, endpoint: string, input: Record<string, unknown>): EnvelopeStyle[] {
  const forced = (process.env.MONID_INPUT_STYLE || "").trim();
  if (forced === "flat" || forced === "queryParams" || forced === "body") return [forced];
  const learned = styleCache.get(`${provider}:${endpoint}`);
  const preferred: EnvelopeStyle[] = provider === "anyapi" ? ["body", "flat", "queryParams"] : ["queryParams", "flat", "body"];
  if (learned === "flat" || learned === "queryParams" || learned === "body") return [learned, ...preferred.filter((s) => s !== learned)];
  return preferred;
}

function envelopeBody(style: EnvelopeStyle, input: Record<string, unknown>): Record<string, unknown> {
  if (style === "queryParams") return { queryParams: input };
  if (style === "body") return { body: input };
  return input;
}

function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function parseOutput(output: unknown): unknown {
  if (typeof output === "string") {
    try {
      return JSON.parse(output);
    } catch {
      return output;
    }
  }
  return output;
}

function priceFromResult(result: Record<string, unknown>, fallbackUsd: number): number {
  const price = asObject(result.price);
  const amount = Number(price.amount ?? price.value ?? result.cost ?? result.costUsd);
  if (Number.isFinite(amount) && amount >= 0) {
    // Monid price.amount is reported in USD on current docs; billing.actualCost is micro-dollars.
    if (amount > 10 && amount < 100000 && result.billing) return amount / 1_000_000;
    return amount;
  }
  const billing = asObject(result.billing);
  const actual = Number(billing.actualCost ?? billing.cost);
  if (Number.isFinite(actual) && actual >= 0) {
    if (actual > 10) return actual / 1_000_000;
    return actual;
  }
  return fallbackUsd;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollRun(runId: string, key: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const deadline = Date.now() + 24000;
  let interval = 600;
  while (Date.now() < deadline) {
    await sleep(interval);
    interval = Math.min(2000, Math.round(interval * 1.4));
    const res = await fetch(`${baseUrl()}/v1/runs/${encodeURIComponent(runId)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal,
    });
    const body = asObject(await res.json().catch(() => ({})));
    const status = String(body.status ?? "").toUpperCase();
    if (["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"].includes(status)) {
      if (status === "COMPLETED") return body;
      throw new MonidError(`Monid run ended with ${status}`, 502, `MONID_${status}`);
    }
  }
  throw new MonidError("Monid run timed out while polling", 504, "MONID_TIMEOUT");
}

async function rawRun(
  provider: string,
  endpoint: string,
  input: Record<string, unknown>,
  style: EnvelopeStyle,
  maxCost: number,
  key: string,
): Promise<{ result: Record<string, unknown>; httpStatus: number }> {
  const signal = AbortSignal.timeout(MAX_CALL_MS);
  const send = async (includeMaxCost: boolean) => {
    const payload: Record<string, unknown> = {
      provider,
      endpoint,
      input: envelopeBody(style, input),
    };
    if (includeMaxCost && Number.isFinite(maxCost) && maxCost > 0) payload.maxCost = maxCost;
    return fetch(`${baseUrl()}/v1/run`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal,
    });
  };

  let res = await send(true);
  let text = await res.text().catch(() => "");
  let body = asObject(safeJson(text));

  // Some deployments reject maxCost; retry once without it when the error mentions it.
  const errText = String(body.error ?? body.message ?? text ?? "").toLowerCase();
  if (!res.ok && errText.includes("maxcost")) {
    res = await send(false);
    text = await res.text().catch(() => "");
    body = asObject(safeJson(text));
  }

  if (res.status === 202 || body.runId || ["QUEUED", "RUNNING", "PENDING"].includes(String(body.status ?? "").toUpperCase())) {
    const runId = String(body.runId ?? body.id ?? "");
    if (runId) body = await pollRun(runId, key, signal);
  }
  return { result: body, httpStatus: res.status };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function monidRun(
  provider: string,
  endpoint: string,
  input: Record<string, unknown>,
  opts: { maxCostUsd?: number; fallbackPriceUsd?: number; timeoutMs?: number } = {},
): Promise<MonidResult> {
  const key = apiKey();
  const maxCost = opts.maxCostUsd ?? 0.03;
  const fallbackPrice = opts.fallbackPriceUsd ?? 0.01;

  const styles = envelopeCandidates(provider, endpoint, input);
  let lastError: MonidError | null = null;

  for (const style of styles) {
    const ck = cacheKey(provider, endpoint, { input, style });
    const hit = cache.get(ck);
    if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) {
      return { output: hit.output, priceUsd: 0, fetchedAt: hit.fetchedAt, cached: true, rawStatus: "COMPLETED", style };
    }
    const inflightKey = `${provider}:${endpoint}:${ck}`;
    const existing = inflight.get(inflightKey);
    if (existing) {
      const shared = await existing;
      return { ...shared, priceUsd: 0, cached: true };
    }

    const work = (async (): Promise<MonidResult> => {
      let result: Record<string, unknown>;
      let httpStatus: number;
      try {
        ({ result, httpStatus } = await rawRun(provider, endpoint, input, style, maxCost, key));
      } catch (err) {
        if (err instanceof MonidError) throw err;
        throw new MonidError(err instanceof Error ? err.message : "Monid request failed", 502, "MONID_NETWORK");
      }
      const providerStatus = Number(asObject(result.providerResponse).httpStatus ?? 0);
      const status = String(result.status ?? "").toUpperCase();
      const errorObj = asObject(result.error);
      const errorCode = String(result.errorCode ?? errorObj.code ?? "");
      if (httpStatus === 401 || httpStatus === 403) {
        throw new MonidError("Monid authentication failed — check MONID_API_KEY", 502, "MONID_AUTH", providerStatus);
      }
      if (httpStatus === 402 || status === "BLOCKED" || errorCode === "MAX_COST_EXCEEDED") {
        throw new MonidError("Monid budget cap reached for this workspace", 402, "MONID_BUDGET", providerStatus);
      }
      if (httpStatus === 429 || providerStatus === 429) {
        throw new MonidError("Monid rate limit reached — try again shortly", 429, "MONID_RATE_LIMIT", providerStatus);
      }
      if (httpStatus >= 400 || (providerStatus >= 400 && providerStatus !== 0) || status !== "COMPLETED" || result.output == null) {
        const message = String(errorObj.message ?? result.error ?? result.message ?? `Monid returned ${httpStatus || status}`);
        const retryableEnvelope = httpStatus === 400 || httpStatus === 404 || httpStatus === 405 || httpStatus === 415 || httpStatus === 422 || providerStatus === 400 || providerStatus === 404 || providerStatus === 422;
        throw new MonidError(message.slice(0, 240), retryableEnvelope ? 422 : 502, retryableEnvelope ? "MONID_ENVELOPE" : "MONID_PROVIDER", providerStatus);
      }
      const priceUsd = priceFromResult(result, fallbackPrice);
      const fetchedAt = new Date().toISOString();
      const output = parseOutput(result.output);
      cache.set(ck, { savedAt: Date.now(), output, priceUsd, fetchedAt });
      styleCache.set(`${provider}:${endpoint}`, style);
      return {
        output,
        priceUsd,
        fetchedAt,
        cached: false,
        rawStatus: status || "COMPLETED",
        style,
      };
    })();

    inflight.set(inflightKey, work);
    try {
      const out = await work;
      return out;
    } catch (err) {
      lastError = err instanceof MonidError ? err : new MonidError(String(err), 502, "MONID_ERROR");
      const code = lastError.code;
      // Only try another envelope when the first attempt looks like a schema/envelope rejection.
      if (code !== "MONID_ENVELOPE" && code !== "MONID_PROVIDER") throw lastError;
      if (code === "MONID_PROVIDER" && lastError.providerStatus !== 400 && lastError.providerStatus !== 404 && lastError.providerStatus !== 422) {
        throw lastError;
      }
    } finally {
      inflight.delete(inflightKey);
    }
  }
  throw lastError ?? new MonidError("Monid request failed", 502, "MONID_ERROR");
}

// ---------------------------------------------------------------------------
// Defensive output parsing
// ---------------------------------------------------------------------------

function normKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Breadth-first search for the first matching key across nested objects/arrays. */
function findValue(root: unknown, keys: string[], maxDepth = 4): unknown {
  const wanted = new Set(keys.map(normKey));
  const queue: { value: unknown; depth: number }[] = [{ value: root, depth: 0 }];
  let visited = 0;
  while (queue.length && visited < 2500) {
    const { value, depth } = queue.shift()!;
    visited += 1;
    if (!value || typeof value !== "object" || depth > maxDepth) continue;
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 40)) queue.push({ value: item, depth: depth + 1 });
      continue;
    }
    const obj = value as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (wanted.has(normKey(k)) && v !== null && v !== undefined && v !== "") return v;
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === "object") queue.push({ value: v, depth: depth + 1 });
    }
  }
  return undefined;
}

function asString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const s = obj.name ?? obj.label ?? obj.value ?? obj.city ?? obj.title;
    if (typeof s === "string") return s.trim();
    const city = typeof obj.city === "string" ? obj.city : "";
    const state = typeof obj.state === "string" ? obj.state : "";
    if (city || state) return [city, state].filter(Boolean).join(", ");
  }
  return "";
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.\-]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  if (Array.isArray(value)) return asNumber(value[0]);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return asNumber(obj.amount ?? obj.value ?? obj.price ?? obj.usd ?? obj.low ?? obj.min);
  }
  return null;
}

function asCents(value: unknown): number {
  const n = asNumber(value);
  if (n == null) return 0;
  return Math.max(0, Math.round(n * 100));
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["items", "results", "rows", "data", "lots", "listings", "records", "vehicles"]) {
      const v = obj[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

function extractRows(output: unknown): Record<string, unknown>[] {
  if (Array.isArray(output)) return output.filter((x) => x && typeof x === "object") as Record<string, unknown>[];
  if (!output || typeof output !== "object") return [];
  const root = output as Record<string, unknown>;
  const data = root.data;
  for (const candidate of [root.items, root.results, root.rows, root.lots, root.listings, root.records, asObject(data).items, asObject(data).results, asObject(data).rows, asObject(data).lots, asObject(data).listings, data]) {
    if (Array.isArray(candidate)) return candidate.filter((x) => x && typeof x === "object") as Record<string, unknown>[];
  }
  return [];
}

const US_STATE_RE = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;

function stateFrom(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    const s = asString(candidate).toUpperCase();
    if (!s) continue;
    if (/^[A-Z]{2}$/.test(s)) return s;
    const m = s.match(US_STATE_RE);
    if (m) return m[1];
    const parts = s.split(/[,\s]+/).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && /^[A-Z]{2}$/.test(last)) return last;
  }
  return "";
}

function dateFrom(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number" && value > 1_000_000_000_000) {
    return new Date(value).toISOString().slice(0, 10);
  }
  if (typeof value === "number" && value > 1_000_000_000) {
    return new Date(value * 1000).toISOString().slice(0, 10);
  }
  const s = asString(value);
  if (!s) return "";
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  const m = s.match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : s.slice(0, 24);
}

function titleClassFrom(raw: string): LotFacts["titleClass"] {
  const s = raw.toUpperCase();
  if (!s) return "unknown";
  if (/NON[- ]?REPAIR|JUNK|PARTS[- ]?ONLY|SCRAP|DISMANTLE/.test(s)) return "non-repairable";
  if (/CLEAN/.test(s) && !/SALVAGE/.test(s)) return "clean";
  if (/SALVAGE|REBUILT|FLOOD|HAIL|THEFT|RECONSTRUCTED|INSURANCE|NON[- ]?CLEAN/.test(s)) return "non-clean";
  return "unknown";
}

function parseVehicleFromTitle(title: string): { year: number | null; make: string; model: string } {
  const cleaned = title.replace(/[—|].*$/, "").trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const year = tokens[0] && /^(19|20)\d{2}$/.test(tokens[0]) ? Number(tokens[0]) : null;
  const make = year && tokens[1] ? tokens[1].replace(/[^A-Za-z-]/g, "") : "";
  const model = year && tokens[2] ? tokens[2].replace(/[^A-Za-z0-9-]/g, "") : "";
  return { year, make, model };
}

function normalizeLotId(value: string): string {
  return value.trim().replace(/^[01]-/, "");
}

function lotCandidates(ref: string): string[] {
  const bare = stripLotPrefix(ref);
  if (/^[01]-/.test(ref)) return [ref, bare];
  return [`1-${bare}`, bare];
}

function normalizeDetail(output: unknown, ref: string, fetchedAt: string, lotNumberUsed: string): LotFacts {
  const root = output && typeof output === "object" ? output : {};
  const base = asObject(root);
  const enriched = asObject(
    (base.enriched_details as unknown) ?? (base.enrichedDetails as unknown) ?? (base.detail as unknown) ?? (base.lot as unknown) ?? (base.vehicle as unknown) ?? (base.item as unknown) ?? (base.data as unknown),
  );
  const find = (keys: string[]) => findValue(base, keys) ?? findValue(enriched, keys);

  const titleRaw = asString(find(["title", "vehicle", "vehicleTitle", "vehicle_name", "name", "lot_title"]));
  const parsed = parseVehicleFromTitle(titleRaw);

  const year = asNumber(find(["year", "modelYear", "vehicleYear"])) ?? parsed.year;
  const make = asString(find(["make", "vehicleMake", "manufacturer"])) || parsed.make;
  const model = asString(find(["model", "vehicleModel"])) || parsed.model;
  const trim = asString(find(["trim", "vehicleTrim", "trimLevel", "series"]));

  const damageRaw = find(["primaryDamage", "primary_damage", "damage", "damageDescription", "damageType", "primary_damage_type"]);
  const secondaryRaw = find(["secondaryDamage", "secondary_damage"]);
  const damage = asString(damageRaw);
  const secondaryDamage = asString(secondaryRaw);

  const titleBrandRaw = asString(
    find([
      "titleBrand",
      "title_brand",
      "saleDocument",
      "sale_document",
      "sale_document_type",
      "documentType",
      "docType",
      "titleType",
      "title_code",
      "titleCode",
      "title",
    ]),
  );
  const titleClass = titleClassFrom(titleBrandRaw);

  const runDrive = asString(find(["runCondition", "run_condition", "runDrive", "run_drive", "condition", "starts", "engineStart", "keys"]));
  const odometer = asNumber(find(["odometer", "odometerReading", "mileage", "miles", "odo"]));
  const location = asString(find(["location", "yard", "yardName", "yard_name", "locationName", "location_name", "facility", "branch"]));
  const stateRaw = asString(find(["state", "locationState", "yardState", "location_state"]));
  const state = stateFrom(stateRaw, location);

  const currentBid = asCents(
    find(["currentBid", "current_bid", "highBid", "high_bid", "currentBidAmount", "current_bid_amount", "bid", "highestBid", "highest_bid"]) ?? 0,
  );
  const estRetail = asCents(
    find([
      "estRetail",
      "est_retail",
      "estimatedRetailValue",
      "estimated_retail_value",
      "retailValue",
      "retail_value",
      "erv",
      "estimatedValue",
      "estimated_value",
    ]) ?? 0,
  );
  const truckingRaw = find(["trucking", "truckingEstimate", "trucking_estimate", "transport", "transportEstimate", "shippingEstimate", "shipping_estimate"]);
  const trucking = truckingRaw == null ? null : asCents(truckingRaw);

  const vin = asString(find(["vin", "VIN", "vehicleIdentificationNumber"]));
  const url = asString(find(["url", "lotUrl", "lot_url", "link", "detailUrl", "detail_url"])) || "https://bid.cars/";
  const imageUrl = asString(find(["image", "imageUrl", "image_url", "thumbnail", "thumbnailUrl", "photo", "photos"]));
  const auction = asString(find(["auction", "auctionHouse", "source", "marketplace"])) || "Copart";

  const flags: string[] = [];
  if (/WATER|FLOOD/i.test(`${damage} ${secondaryDamage}`)) flags.push("WATER");

  const vehicle = [year ?? "", make, model, trim].filter(Boolean).join(" ").trim() || titleRaw || `Lot ${normalizeLotId(ref)}`;
  const missing = [year, make, model].some((x) => !x) || odometer == null || !damage || !location;

  return {
    lotId: normalizeLotId(ref),
    vehicle,
    year: year ?? null,
    make,
    model,
    trim,
    vin,
    damage,
    secondaryDamage,
    titleBrand: titleBrandRaw || "Unknown",
    titleClass,
    runDrive,
    odometer: odometer != null ? Math.round(odometer) : null,
    location,
    state,
    currentBidCents: currentBid,
    bidSeenAt: fetchedAt,
    estRetailCents: estRetail > 0 ? estRetail : null,
    truckingCents: trucking,
    auction,
    url,
    imageUrl,
    fetchedAt,
    dataStatus: missing ? "partial" : "ready",
    dataError: missing ? "Some lot facts were missing from the provider response" : "",
    flags,
  };
}

function rowTitle(row: Record<string, unknown>, fallback: string): string {
  const t = asString(findValue(row, ["title", "vehicle", "name", "listingTitle", "heading"]));
  if (t) return t;
  const year = asString(findValue(row, ["year"]));
  const make = asString(findValue(row, ["make"]));
  const model = asString(findValue(row, ["model"]));
  const trim = asString(findValue(row, ["trim"]));
  return [year, make, model, trim].filter(Boolean).join(" ") || fallback;
}

function normalizeEndedRow(row: Record<string, unknown>, lot: LotFacts, idx: number, prov: ProvenanceRef, opts: { fromSimilar?: boolean; fromSalesHistory?: boolean } = {}): RawComp {
  const title = rowTitle(row, `${lot.year ?? ""} ${lot.make} ${lot.model} ${lot.trim}`.trim());
  const year = asNumber(findValue(row, ["year", "modelYear"]));
  const trim = asString(findValue(row, ["trim", "trimLevel"]));
  const odometer = asNumber(findValue(row, ["odometer", "odometerReading", "mileage", "miles"]));
  const state = stateFrom(
    findValue(row, ["state", "locationState", "yardState"]),
    findValue(row, ["location", "yard", "locationName"]),
  );
  const location = asString(findValue(row, ["location", "yard", "locationName", "city"])) || (state ? `${state}, US` : "");
  const damage = asString(findValue(row, ["primaryDamage", "primary_damage", "damage", "damageType", "damageDescription"]));
  const finalRaw = findValue(row, [
    "finalBid",
    "final_bid",
    "finalBidUsd",
    "final_bid_usd",
    "finalPrice",
    "final_price",
    "soldPrice",
    "sold_price",
    "salePrice",
    "sale_price",
    "hammerPrice",
    "hammer_price",
  ]);
  const fallbackRaw = findValue(row, ["price", "soldPrice", "salePrice", "amount", "highBid", "high_bid", "currentBid", "current_bid"]);
  let priceCents = 0;
  if (opts.fromSalesHistory || opts.fromSimilar) {
    priceCents = asCents(finalRaw ?? fallbackRaw ?? 0);
  } else {
    priceCents = finalRaw != null ? asCents(finalRaw) : 0;
  }
  const date = dateFrom(findValue(row, ["soldDate", "sold_date", "saleDate", "sale_date", "endDate", "end_date", "endedAt", "ended_at", "date", "soldAt"]));
  const url = asString(findValue(row, ["url", "lotUrl", "lot_url", "link", "detailUrl"])) || "https://bid.cars/";
  const id = asString(findValue(row, ["id", "lotId", "lot_id", "lotNumber", "lot_number"])) || `${idx}-${title}-${priceCents}`;
  const matchBasis = opts.fromSimilar ? "similar-lot" : opts.fromSalesHistory ? "sales-history" : undefined;
  return {
    id: `end-${lot.lotId}-${id}`,
    kind: "ended",
    title,
    year: year != null ? Math.round(year) : null,
    trim,
    odometer: odometer != null ? Math.round(odometer) : null,
    distanceMi: null,
    priceCents,
    date,
    location,
    state,
    damage,
    source: "Bid.Cars",
    url,
    matchBasis,
    provenance: prov,
  };
}

function normalizeAskRow(row: Record<string, unknown>, lot: LotFacts, idx: number, prov: ProvenanceRef): RawComp {
  const title = rowTitle(row, `${lot.year ?? ""} ${lot.make} ${lot.model} ${lot.trim}`.trim());
  const year = asNumber(findValue(row, ["year", "modelYear"]));
  const trim = asString(findValue(row, ["trim", "trimLevel"]));
  const odometer = asNumber(findValue(row, ["mileage", "odometer", "miles", "odometerReading"]));
  const distanceRaw = asNumber(findValue(row, ["distance", "distanceMi", "distance_miles", "distanceMiles", "distanceFrom"]));
  const priceRaw = findValue(row, ["price", "listPrice", "list_price", "askingPrice", "asking_price", "internetPrice", "salePrice"]);
  const priceCents = asCents(priceRaw ?? 0);
  const date = dateFrom(findValue(row, ["date", "listedDate", "listed_date", "updatedAt", "updated_at", "lastSeen"]));
  const url = asString(findValue(row, ["url", "listingUrl", "listing_url", "link", "vdp"])) || "https://www.carfax.com/";
  const location = asString(findValue(row, ["dealer", "dealerName", "seller", "location", "city"]));
  const state = stateFrom(findValue(row, ["state"]), location);
  const id = asString(findValue(row, ["id", "vin", "stockNumber", "listingId"])) || `${idx}-${title}-${priceCents}`;
  return {
    id: `ask-${lot.lotId}-${id}`,
    kind: "ask",
    title,
    year: year != null ? Math.round(year) : null,
    trim,
    odometer: odometer != null ? Math.round(odometer) : null,
    distanceMi: distanceRaw != null ? Math.round(distanceRaw) : null,
    priceCents,
    date,
    location,
    state,
    damage: "",
    source: "Carfax",
    url,
    provenance: prov,
  };
}

function mergeCompRows(rows: RawComp[]): RawComp[] {
  const seen = new Set<string>();
  const out: RawComp[] = [];
  for (const row of rows) {
    const key = `${row.title}|${row.priceCents}|${row.odometer ?? ""}|${row.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

async function callTracked<T>(
  label: string,
  provider: string,
  endpoint: string,
  input: Record<string, unknown>,
  maxCostUsd: number,
  fallbackPriceUsd: number,
  purpose: string,
  calls: ProvenanceCall[],
  transform: (output: unknown, prov: ProvenanceRef) => T,
): Promise<{ value: T | null; error?: string; fetchedAt: string }> {
  try {
    const res = await monidRun(provider, endpoint, input, { maxCostUsd, fallbackPriceUsd });
    const fetchedAt = res.fetchedAt;
    const prov: ProvenanceRef = {
      provider,
      endpoint,
      priceUsd: res.priceUsd || fallbackPriceUsd,
      fetchedAt,
      cached: res.cached,
    };
    const value = transform(res.output, prov);
    const rowCount = Array.isArray(value) ? value.length : 1;
    calls.push({
      provider,
      endpoint,
      purpose,
      priceUsd: res.cached ? 0 : res.priceUsd,
      rows: rowCount,
      fetchedAt,
      cached: res.cached,
      ok: true,
    });
    return { value, fetchedAt };
  } catch (err) {
    const e = err instanceof MonidError ? err : new MonidError(String(err), 502, "MONID_ERROR");
    calls.push({
      provider,
      endpoint,
      purpose,
      priceUsd: 0,
      rows: 0,
      fetchedAt: new Date().toISOString(),
      cached: false,
      ok: false,
      error: e.message,
    });
    return { value: null, error: e.message, fetchedAt: new Date().toISOString() };
  }
}

function failedLot(ref: string, error: string): LotFacts {
  return {
    lotId: normalizeLotId(ref),
    vehicle: `Lot ${normalizeLotId(ref)}`,
    year: null,
    make: "",
    model: "",
    trim: "",
    vin: "",
    damage: "",
    secondaryDamage: "",
    titleBrand: "Unknown",
    titleClass: "unknown",
    runDrive: "",
    odometer: null,
    location: "",
    state: "",
    currentBidCents: 0,
    bidSeenAt: new Date().toISOString(),
    estRetailCents: null,
    truckingCents: null,
    auction: "Copart",
    url: "https://bid.cars/",
    imageUrl: "",
    fetchedAt: new Date().toISOString(),
    dataStatus: "error",
    dataError: error,
    flags: ["DATA ERROR"],
  };
}

async function fetchOneLot(ref: string, calls: ProvenanceCall[], policy: Policy): Promise<LotFixture> {
  const candidates = lotCandidates(ref);
  let detail: LotFacts | null = null;
  let detailError = "";
  const detailStart = calls.length;

  for (const candidate of candidates) {
    const res = await callTracked(
      "lot",
      "bid.cars",
      "/get_listing_details",
      { lot_number: candidate },
      0.03,
      0.02,
      `Lot ${normalizeLotId(ref)} facts`,
      calls,
      (output, prov) => normalizeDetail(output, ref, prov.fetchedAt, candidate),
    );
    if (res.value) {
      detail = res.value;
      break;
    }
    detailError = res.error || "Lot detail was not found";
  }

  if (!detail) {
    // If the lot was not found, try the bare/prefixed alternate once more through vehicle-by-lot if not already tried.
    return { lot: failedLot(ref, detailError || "Lot details could not be loaded"), asks: [], ended: [] };
  }

  // Clean up duplicate failed detail calls? Keep them in provenance for honesty.
  const lot = detail;
  const fetchedAt = lot.fetchedAt;
  const asks: RawComp[] = [];
  const ended: RawComp[] = [];
  const followUps: Promise<void>[] = [];

  if (lot.year && lot.make && lot.model) {
    // Ended-bid trading range for the same year/make/model.
    followUps.push(
      (async () => {
        const searchInput: Record<string, unknown> = {
          make: lot.make,
          model: lot.model,
          year_from: lot.year,
          year_to: lot.year,
          status: "All",
          page: 1,
          limit: 50,
        };
        const res = await callTracked(
          "search",
          "bid.cars",
          "/search_listings",
          searchInput,
          0.02,
          0.01,
          `${lot.make} ${lot.model} ended-bid comps`,
          calls,
          (output, prov) => {
            const rows = extractRows(output);
            return mergeCompRows(rows.map((row, i) => normalizeEndedRow(row, lot, i, prov)));
          },
        );
        if (res.value) {
          // Exclude the subject lot from its own comps.
          ended.push(...res.value.filter((c) => !c.id.includes(`end-${lot.lotId}-${lot.lotId}`) && !c.title.toLowerCase().includes(lot.lotId.toLowerCase())));
        }
      })(),
    );

    // Similar lots (recent sales) for this lot.
    followUps.push(
      (async () => {
        const res = await callTracked(
          "similar",
          "bid.cars",
          "/get_similar_lots",
          { lot_number: lot.lotId },
          0.02,
          0.01,
          `Lot ${lot.lotId} similar lots`,
          calls,
          (output, prov) => {
            const rows = extractRows(output);
            return rows.map((row, i) => normalizeEndedRow(row, lot, i, prov, { fromSimilar: true }));
          },
        );
        if (res.value) {
          for (const row of res.value) {
            row.id = `${row.id}-sim`;
            ended.push(row);
          }
        }
      })(),
    );

    // Optional sales history (confirmed sold) when enabled by the operator.
    if (process.env.MONID_ENABLE_SALES_HISTORY === "1") {
      followUps.push(
        (async () => {
          const res = await callTracked(
            "sales",
            "bid.cars",
            "/get_sales_history",
            { lot_number: lot.lotId },
            0.02,
            0.01,
            `Lot ${lot.lotId} sales history`,
            calls,
            (output, prov) => {
              const rows = extractRows(output);
              return rows.map((row, i) => normalizeEndedRow(row, lot, i, prov, { fromSalesHistory: true }));
            },
          );
          if (res.value) {
            for (const row of res.value) {
              row.id = `${row.id}-hist`;
              ended.push(row);
            }
          }
        })(),
      );
    }

    // Carfax retail asks near the shop ZIP.
    followUps.push(
      (async () => {
        const baseInput: Record<string, unknown> = {
          zip: policy.zip,
          make: lot.make,
          model: lot.model,
          year_min: lot.year,
          year_max: lot.year,
          rows: 100,
          page: 1,
        };
        const res = await callTracked(
          "carfax",
          "carfax",
          "/search_used_car_listings",
          baseInput,
          0.02,
          0.01,
          `${lot.make} ${lot.model} retail asks near ${policy.zip}`,
          calls,
          (output, prov) => {
            const rows = extractRows(output);
            return rows.map((row, i) => normalizeAskRow(row, lot, i, prov));
          },
        );
        if (res.value) {
          asks.push(...res.value);
        } else if (res.error) {
          // Retry with the documented 25-row page size if a larger page size was rejected.
          const retry = await callTracked(
            "carfax",
            "carfax",
            "/search_used_car_listings",
            { ...baseInput, rows: 25 },
            0.02,
            0.01,
            `${lot.make} ${lot.model} retail asks near ${policy.zip} (25-row retry)`,
            calls,
            (output, prov) => {
              const rows = extractRows(output);
              return rows.map((row, i) => normalizeAskRow(row, lot, i, prov));
            },
          );
          if (retry.value) asks.push(...retry.value);
        }
      })(),
    );
  }

  await Promise.all(followUps);
  return { lot, asks: mergeCompRows(asks), ended: mergeCompRows(ended) };
}

export interface LiveRunResult {
  fixtures: LotFixture[];
  calls: ProvenanceCall[];
  fetchedAt: string;
  warnings: string[];
}

export async function fetchLiveRun(parsed: ParsedBrief, policy: Policy): Promise<LiveRunResult> {
  if (!process.env.MONID_API_KEY) throw new RunError("Live market data is not configured on this server.", "MONID_NOT_CONFIGURED", 503);
  const refs = parsed.lotRefs.slice(0, 12);
  const calls: ProvenanceCall[] = [];
  const warnings: string[] = [];
  const fixtures: LotFixture[] = new Array(refs.length);
  let next = 0;
  const concurrency = 3;

  async function worker() {
    while (true) {
      const i = next++;
      if (i >= refs.length) return;
      const ref = refs[i];
      try {
        fixtures[i] = await fetchOneLot(ref, calls, policy);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Live data error";
        fixtures[i] = { lot: failedLot(ref, message), asks: [], ended: [] };
        warnings.push(`Lot ${normalizeLotId(ref)}: ${message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, refs.length) }, () => worker()));

  const authFailures = calls.filter((c) => !c.ok && /auth|401|403/i.test(`${c.error ?? ""}`));
  if (authFailures.length && calls.every((c) => !c.ok)) {
    throw new RunError("Live market data could not authenticate. Check MONID_API_KEY on the server.", "MONID_AUTH", 502);
  }
  const badLots = fixtures.filter((f) => f.lot.dataStatus === "error");
  if (badLots.length) warnings.push(`${badLots.length} lot${badLots.length === 1 ? "" : "s"} could not be loaded from live data.`);
  const fetchedAt = new Date().toISOString();
  return { fixtures, calls, fetchedAt, warnings };
}

/** Exposed for tests. */
export const __monidInternals = { normalizeDetail, normalizeEndedRow, normalizeAskRow, extractRows, stateFrom, titleClassFrom, dateFrom, lotCandidates };

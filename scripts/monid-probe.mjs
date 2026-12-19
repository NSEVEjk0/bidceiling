#!/usr/bin/env node
/**
 * Monid live-data probe.
 *
 * Usage:
 *   MONID_API_KEY=monid_live_... node scripts/monid-probe.mjs \
 *     --lot 1-84123456 --zip 30301 --make Toyota --model Camry --year 2021
 *
 * Calls the free inspect endpoint for each provider endpoint used by BidCeiling,
 * then performs one paid probe per endpoint (~$0.06 total) and prints the fields
 * found in each response. Raw responses can be saved with --out fixtures/monid-probe.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
function arg(name, fallback = "") {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const lot = arg("lot", "1-84123456");
const zip = arg("zip", "30301");
const make = arg("make", "Toyota");
const model = arg("model", "Camry");
const year = Number(arg("year", "2021"));
const outDir = arg("out", "");
const base = (process.env.MONID_BASE_URL || "https://api.monid.ai").replace(/\/$/, "");
const key = process.env.MONID_API_KEY;
if (!key) {
  console.error("MONID_API_KEY is required. Create a key at https://app.monid.ai/access/api-keys.");
  process.exit(2);
}

const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function inspect(provider, endpoint) {
  for (const p of [`${process.env.MONID_BASE_URL || "https://api.monid.ai"}`.replace(/\/$/, "")]) {
    try {
      const res = await fetch(`${p}/v1/inspect`, { method: "POST", headers, body: JSON.stringify({ provider, endpoint }) });
      const text = await res.text();
      if (res.ok) return { ok: true, data: JSON.parse(text) };
      return { ok: false, status: res.status, text: text.slice(0, 200) };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }
  return { ok: false };
}

async function run(provider, endpoint, input, maxCost) {
  const res = await fetch(`${base}/v1/run`, {
    method: "POST",
    headers,
    body: JSON.stringify({ provider, endpoint, input, maxCost }),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* raw */ }
  return { status: res.status, body, text };
}

function keysOf(value, depth = 0, prefix = "", out = []) {
  if (!value || typeof value !== "object" || depth > 3 || out.length > 80) return out;
  if (Array.isArray(value)) {
    if (value[0] && typeof value[0] === "object") keysOf(value[0], depth + 1, prefix + "[0].", out);
    return out;
  }
  for (const [k, v] of Object.entries(value)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out.push(prefix + k + " {…}");
      keysOf(v, depth + 1, prefix + k + ".", out);
    } else if (Array.isArray(v)) {
      out.push(prefix + k + ` [${v.length}]`);
      if (v[0] && typeof v[0] === "object") keysOf(v[0], depth + 1, prefix + k + "[0].", out);
    } else {
      out.push(prefix + k);
    }
  }
  return out;
}

function pickRows(output) {
  if (!output || typeof output !== "object") return [];
  for (const c of [output.data?.items, output.data?.results, output.data?.rows, output.items, output.results, output.rows, output.data]) {
    if (Array.isArray(c)) return c;
  }
  return [];
}

const inspectList = [
  ["bid.cars", "/get_listing_details"],
  ["bid.cars", "/search_listings"],
  ["bid.cars", "/get_similar_lots"],
  ["bid.cars", "/get_sales_history"],
  ["carfax", "/search_used_car_listings"],
];

console.log("Monid probe → " + base);
for (const [provider, endpoint] of inspectList) {
  const r = await inspect(provider, endpoint);
  console.log(`inspect ${provider} ${endpoint}: ${r.ok ? "ok" : "http " + (r.status ?? "?")}`);
  if (r.ok) {
    const d = r.data ?? {};
    const schemas = d.input?.queryParams ?? d.input?.body ?? d.input ?? d.schema ?? d;
    const sample = JSON.stringify(schemas).slice(0, 600);
    console.log("  schema:", sample + (sample.length >= 600 ? "…" : ""));
  }
}

const detail = await run("bid.cars", "/get_listing_details", { lot_number: lot }, 0.03);
console.log(`\nrun bid.cars /get_listing_details [${detail.status}]:`, detail.body?.status ?? detail.text.slice(0, 120));
console.log("  price:", JSON.stringify(detail.body?.price ?? detail.body?.billing ?? null).slice(0, 160));
const detailOutput = detail.body?.output;
console.log("  fields:", keysOf(detailOutput).join(", ").slice(0, 1800));

let resolvedLot = lot;
const detailText = typeof detailOutput === "object" ? JSON.stringify(detailOutput) : "";
const lotMatch = detailText.match(/"(?:lot_number|lotNumber|lot_id|lotId)"\s*:\s*"([^"]+)"/i);
if (lotMatch) resolvedLot = lotMatch[1];

const search = await run("bid.cars", "/search_listings", { make, model, year_from: year, year_to: year, status: "All", page: 1, limit: 50 }, 0.02);
let searchRows = pickRows(search.body?.output);
if (!searchRows.length) {
  const retry = await run("bid.cars", "/search_listings", { make, model, year_min: year, year_max: year, page: 1, limit: 50 }, 0.02);
  if (retry.status < 400) { searchRows = pickRows(retry.body?.output); console.log(`  search_listings year_min/year_max fallback: ${searchRows.length} rows`); }
}
console.log(`\nrun bid.cars /search_listings [${search.status}]: ${searchRows.length} rows`);
if (searchRows[0]) console.log("  first row fields:", keysOf(searchRows[0]).join(", ").slice(0, 1400));

const similar = await run("bid.cars", "/get_similar_lots", { lot_number: resolvedLot }, 0.02);
const similarRows = pickRows(similar.body?.output);
console.log(`\nrun bid.cars /get_similar_lots [${similar.status}]: ${similarRows.length} rows`);
if (similarRows[0]) console.log("  first row fields:", keysOf(similarRows[0]).join(", ").slice(0, 1200));

const carfax = await run("carfax", "/search_used_car_listings", { zip, make, model, year_min: year, year_max: year, rows: 100, page: 1 }, 0.02);
let carfaxRows = pickRows(carfax.body?.output);
if (!carfaxRows.length && carfax.status >= 400) {
  const retry = await run("carfax", "/search_used_car_listings", { zip, make, model, year_min: year, year_max: year, rows: 25, page: 1 }, 0.02);
  if (retry.status < 400) { carfaxRows = pickRows(retry.body?.output); console.log(`  carfax rows=25 fallback: ${carfaxRows.length} rows`); }
}
console.log(`\nrun carfax /search_used_car_listings [${carfax.status}]: ${carfaxRows.length} rows`);
if (carfaxRows[0]) console.log("  first row fields:", keysOf(carfaxRows[0]).join(", ").slice(0, 1400));

if (outDir) {
  await mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(join(outDir, `probe-${stamp}.json`), JSON.stringify({ lot, zip, make, model, year, detail, search, similar, carfax }, null, 2));
  console.log("\nraw responses saved to " + outDir);
}
console.log("\nNext: verify the field names above against src/lib/monid.ts normalizers, and run a preview + live sample run in the desk.");

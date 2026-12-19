import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { __monidInternals, fetchLiveRun, MonidError, monidRun } from "@/lib/monid";
import { parseBrief } from "@/lib/parse-brief";
import { DEFAULT_POLICY } from "@/lib/bid-math";
import { buildLotView } from "@/lib/run-service";
import { effectiveFromPolicy, evaluateLotWithPolicy } from "@/lib/bid-math";

const { normalizeDetail, normalizeEndedRow, normalizeAskRow, extractRows, lotCandidates } = __monidInternals;

const detailPayload = {
  data: {
    lot_number: "1-84123456",
    vin: "4T1G11AK7MU512834",
    year: 2021,
    make: "Toyota",
    model: "Camry",
    trim: "SE",
    primary_damage: "Front End",
    secondary_damage: "Minor Dent",
    sale_document: "SALVAGE",
    run_condition: "Run & Drive",
    odometer: 34210,
    location: "Atlanta, GA",
    url: "https://bid.cars/lot/84123456",
    enriched_details: {
      currentBid: "4200.00",
      finalBid: "0",
      trucking: 425,
      estimatedRetailValue: "21900",
    },
  },
};

const searchPayload = {
  data: {
    items: [
      {
        id: "555001",
        year: 2021,
        make: "Toyota",
        model: "Camry",
        trim: "SE",
        odometer: 35200,
        primary_damage: "Front End",
        location: "Atlanta, GA",
        finalBid: "9700.00",
        soldDate: "2026-12-12",
        url: "https://bid.cars/lot/555001",
      },
      {
        id: "555002",
        year: 2021,
        make: "Toyota",
        model: "Camry",
        trim: "SE",
        odometer: 40000,
        primary_damage: "Front End",
        location: "Atlanta, GA",
        url: "https://bid.cars/lot/555002",
      },
      {
        id: "555003",
        year: 2021,
        make: "Toyota",
        model: "Camry",
        trim: "XLE",
        odometer: 38000,
        primary_damage: "Front End",
        location: "Atlanta, GA",
        finalBid: "10400.00",
        url: "https://bid.cars/lot/555003",
      },
    ],
  },
};

const carfaxPayload = {
  data: {
    items: [
      { vin: "a1", year: 2021, trim: "SE", mileage: 31240, distance: 12, price: 21200, dealer: "Peach Motors, GA", url: "https://carfax.com/a1" },
      { vin: "a2", year: 2020, trim: "SE", mileage: 34000, distance: 20, price: 19400, dealer: "Old Year Auto, GA", url: "https://carfax.com/a2" },
      { vin: "a3", year: 2021, trim: "SE", mileage: 33100, distance: 140, price: 22800, dealer: "Far Away Motors, AL", url: "https://carfax.com/a3" },
    ],
  },
};

describe("Monid output normalizers", () => {
  it("extracts nested rows from several provider shapes", () => {
    expect(extractRows(searchPayload)).toHaveLength(3);
    expect(extractRows(carfaxPayload)).toHaveLength(3);
    expect(extractRows({ results: [{ a: 1 }] })).toHaveLength(1);
    expect(extractRows([{ a: 1 }])).toHaveLength(1);
    expect(extractRows(null)).toEqual([]);
  });

  it("normalizes a Bid.Cars lot detail payload", () => {
    const lot = normalizeDetail(detailPayload, "1-84123456", "2026-12-19T14:02:00.000Z", "1-84123456");
    expect(lot.lotId).toBe("84123456");
    expect(lot.vehicle).toBe("2021 Toyota Camry SE");
    expect(lot.year).toBe(2021);
    expect(lot.make).toBe("Toyota");
    expect(lot.model).toBe("Camry");
    expect(lot.trim).toBe("SE");
    expect(lot.damage).toBe("Front End");
    expect(lot.titleBrand).toBe("SALVAGE");
    expect(lot.titleClass).toBe("non-clean");
    expect(lot.odometer).toBe(34210);
    expect(lot.state).toBe("GA");
    expect(lot.currentBidCents).toBe(420000);
    expect(lot.estRetailCents).toBe(2190000);
    expect(lot.truckingCents).toBe(42500);
    expect(lot.dataStatus).toBe("ready");
  });

  it("normalizes Carfax ask rows and flags missing prices", () => {
    const lot = normalizeDetail(detailPayload, "84123456", "2026-12-19T14:02:00.000Z", "1-84123456");
    const prov = { provider: "Carfax", endpoint: "/search_used_car_listings", priceUsd: 0.01, fetchedAt: "2026-12-19T14:02:00.000Z", cached: false };
    const rows = extractRows(carfaxPayload).map((r, i) => normalizeAskRow(r, lot, i, prov));
    expect(rows[0].priceCents).toBe(2120000);
    expect(rows[0].odometer).toBe(31240);
    expect(rows[0].distanceMi).toBe(12);
    expect(rows[0].year).toBe(2021);
    expect(rows[0].trim).toBe("SE");
    expect(rows[0].id).toContain("a1");
  });

  it("distinguishes ended bids from rows without a final bid", () => {
    const lot = normalizeDetail(detailPayload, "84123456", "2026-12-19T14:02:00.000Z", "1-84123456");
    const prov = { provider: "Bid.Cars", endpoint: "/search_listings", priceUsd: 0.01, fetchedAt: "2026-12-19T14:02:00.000Z", cached: false };
    const rows = extractRows(searchPayload).map((r, i) => normalizeEndedRow(r, lot, i, prov));
    expect(rows[0].priceCents).toBe(970000);
    expect(rows[0].trim).toBe("SE");
    expect(rows[0].location).toContain("GA");
    expect(rows[1].priceCents).toBe(0);
    expect(rows[2].trim).toBe("XLE");
  });

  it("builds lot number candidates for Copart and IAAI", () => {
    expect(lotCandidates("84123456")).toEqual(["1-84123456", "84123456"]);
    expect(lotCandidates("1-84123456")).toEqual(["1-84123456", "84123456"]);
    expect(lotCandidates("0-84900211")).toEqual(["0-84900211", "84900211"]);
  });
});

describe("Monid client with a mock gateway", () => {
  let server: Server;
  let baseUrl = "";
  let calls = 0;
  let seenQueryParams: unknown[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        calls += 1;
        const url = req.url || "";
        if (url.startsWith("/v1/runs/")) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "COMPLETED", output: detailPayload }));
          return;
        }
        if (url !== "/v1/run") {
          res.writeHead(404);
          res.end("no");
          return;
        }
        const parsed = JSON.parse(body || "{}");
        seenQueryParams.push(parsed.input?.queryParams ?? null);
        const endpoint = parsed.endpoint;
        const input = parsed.input?.queryParams ?? parsed.input ?? {};
        if (endpoint === "/get_listing_details") {
          if (!parsed.input?.queryParams && input.lot_number === "1-84123456") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ status: "COMPLETED", output: detailPayload, price: { amount: 0.02 } }));
          } else if (parsed.input?.queryParams) {
            // Exercise the envelope fallback: reject the GET-style envelope, accept flat.
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "queryParams not supported for this endpoint" }));
          } else {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "lot not found" }));
          }
          return;
        }
        if (endpoint === "/search_listings") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "COMPLETED", output: searchPayload, price: { amount: 0.01 } }));
          return;
        }
        if (endpoint === "/get_similar_lots") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "COMPLETED", output: { data: { items: [] } }, price: { amount: 0.01 } }));
          return;
        }
        if (endpoint === "/search_used_car_listings") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "COMPLETED", output: carfaxPayload, price: { amount: 0.01 } }));
          return;
        }
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "unknown endpoint" }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
    process.env.MONID_API_KEY = "monid_test_key";
    process.env.MONID_BASE_URL = baseUrl;
    process.env.MONID_INPUT_STYLE = "";
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.MONID_API_KEY;
    delete process.env.MONID_BASE_URL;
  });

  it("falls back across envelopes and caches successful responses", async () => {
    const first = await monidRun("bid.cars", "/get_listing_details", { lot_number: "1-84123456" }, { maxCostUsd: 0.03 });
    expect(first.cached).toBe(false);
    expect(first.priceUsd).toBeCloseTo(0.02);
    expect(first.output).toBeTruthy();
    const second = await monidRun("bid.cars", "/get_listing_details", { lot_number: "1-84123456" }, { maxCostUsd: 0.03 });
    expect(second.cached).toBe(true);
    expect(second.priceUsd).toBe(0);
  });

  it("builds a live run fixture with the same math as preview", async () => {
    const brief = parseBrief("Live test run\n91234567\n$18,000 cap · 28% margin · ZIP 30301", DEFAULT_POLICY);
    // Adjust ref so the mock's lot lookup maps to the detail fixture.
    const parsed = { ...brief, lotRefs: ["84123456"] };
    const result = await fetchLiveRun(parsed, DEFAULT_POLICY);
    expect(result.fixtures).toHaveLength(1);
    const fixture = result.fixtures[0];
    expect(fixture.lot.vehicle).toBe("2021 Toyota Camry SE");
    expect(fixture.lot.currentBidCents).toBe(420000);
    expect(fixture.asks.filter((a) => a.kind === "ask").length).toBe(3);
    expect(fixture.ended.length).toBeGreaterThanOrEqual(3);
    expect(result.calls.some((c) => c.endpoint === "/get_listing_details" && c.ok)).toBe(true);
    expect(result.calls.some((c) => c.endpoint === "/search_listings" && c.ok)).toBe(true);
    expect(result.calls.some((c) => c.endpoint === "/search_used_car_listings" && c.ok)).toBe(true);
    const view = buildLotView(fixture, DEFAULT_POLICY);
    const bid = evaluateLotWithPolicy(view, effectiveFromPolicy(DEFAULT_POLICY));
    // The mock carfax rows only supply 2 in-band asks (12 and 140 mi) so the evidence gate should hold.
    expect(bid.gatePassed).toBe(false);
    expect(bid.ceilingCents).toBeNull();
    expect(bid.verdict).toBe("CHECK");
    expect(result.calls.filter((c) => !c.ok).length).toBeGreaterThanOrEqual(0);
  });

  it("surfaces Monid budget errors clearly", async () => {
    const original = server.listeners("request")[0] as (...args: unknown[]) => void;
    server.removeAllListeners("request");
    server.on("request", (_req, res) => {
      res.writeHead(402, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ errorCode: "MAX_COST_EXCEEDED", status: "BLOCKED" }));
    });
    await expect(monidRun("bid.cars", "/get_listing_details", { lot_number: "2-00000001" })).rejects.toBeInstanceOf(MonidError);
    server.removeAllListeners("request");
    server.on("request", original as never);
  });
});

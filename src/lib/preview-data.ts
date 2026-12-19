import type { LotFacts, ProvenanceRef, ProvenanceCall } from "./types";
import type { RawComp } from "./comp-selection";

export const PREVIEW_FETCHED_AT = "2026-12-19T14:02:00.000Z";

function prov(provider: string, endpoint: string, priceUsd: number): ProvenanceRef {
  return { provider, endpoint, priceUsd, fetchedAt: PREVIEW_FETCHED_AT, cached: false };
}

const carfaxProv = () => prov("Carfax", "/search_used_car_listings", 0.01);
const bidcarsSearchProv = () => prov("Bid.Cars", "/search_listings", 0.01);
const bidcarsSimilarProv = () => prov("Bid.Cars", "/get_similar_lots", 0.01);

const camryLot: LotFacts = {
  lotId: "84123456",
  vehicle: "2021 Toyota Camry SE",
  year: 2021,
  make: "Toyota",
  model: "Camry",
  trim: "SE",
  vin: "4T1G11AK7MU512834",
  damage: "Front end",
  secondaryDamage: "Minor dent",
  titleBrand: "Salvage",
  titleClass: "non-clean",
  runDrive: "Run & Drive",
  odometer: 34210,
  location: "Atlanta, GA",
  state: "GA",
  currentBidCents: 420000,
  bidSeenAt: PREVIEW_FETCHED_AT,
  estRetailCents: 2190000,
  truckingCents: 42500,
  auction: "Copart",
  url: "https://bid.cars/",
  imageUrl: "",
  fetchedAt: PREVIEW_FETCHED_AT,
  dataStatus: "ready",
  dataError: "",
  flags: [],
};

const civicLot: LotFacts = {
  lotId: "84900211",
  vehicle: "2020 Honda Civic EX",
  year: 2020,
  make: "Honda",
  model: "Civic",
  trim: "EX",
  vin: "19XFC2F8XLE019384",
  damage: "Rear end",
  secondaryDamage: "",
  titleBrand: "Salvage",
  titleClass: "non-clean",
  runDrive: "Run & Drive",
  odometer: 48900,
  location: "Marietta, GA",
  state: "GA",
  currentBidCents: 600000,
  bidSeenAt: PREVIEW_FETCHED_AT,
  estRetailCents: 1940000,
  truckingCents: 35000,
  auction: "Copart",
  url: "https://bid.cars/",
  imageUrl: "",
  fetchedAt: PREVIEW_FETCHED_AT,
  dataStatus: "ready",
  dataError: "",
  flags: [],
};

const rav4Lot: LotFacts = {
  lotId: "85541007",
  vehicle: "2022 Toyota RAV4 XLE",
  year: 2022,
  make: "Toyota",
  model: "RAV4",
  trim: "XLE",
  vin: "2T3P1RFV5NW271046",
  damage: "Water/Flood",
  secondaryDamage: "All over",
  titleBrand: "Salvage",
  titleClass: "non-clean",
  runDrive: "Stationary",
  odometer: 22400,
  location: "Savannah, GA",
  state: "GA",
  currentBidCents: 510000,
  bidSeenAt: PREVIEW_FETCHED_AT,
  estRetailCents: 2980000,
  truckingCents: 65000,
  auction: "Copart",
  url: "https://bid.cars/",
  imageUrl: "",
  fetchedAt: PREVIEW_FETCHED_AT,
  dataStatus: "ready",
  dataError: "",
  flags: ["WATER"],
};

function ask(
  id: string,
  title: string,
  year: number,
  trim: string,
  odometer: number,
  distanceMi: number,
  priceDollars: number,
  date: string,
): RawComp {
  return {
    id,
    kind: "ask",
    title,
    year,
    trim,
    odometer,
    distanceMi,
    priceCents: Math.round(priceDollars * 100),
    date,
    location: "Atlanta, GA",
    state: "GA",
    damage: "",
    source: "Carfax",
    url: "https://www.carfax.com/",
    provenance: carfaxProv(),
  };
}

function ended(
  id: string,
  title: string,
  year: number,
  trim: string,
  odometer: number,
  priceDollars: number,
  date: string,
  state: string,
  damage: string,
  opts: { similar?: boolean } = {},
): RawComp {
  return {
    id,
    kind: "ended",
    title,
    year,
    trim,
    odometer,
    distanceMi: null,
    priceCents: priceDollars > 0 ? Math.round(priceDollars * 100) : 0,
    date,
    location: `${state}, US`,
    state,
    damage,
    source: "Bid.Cars",
    url: "https://bid.cars/",
    matchBasis: opts.similar ? "similar-lot" : undefined,
    provenance: opts.similar ? bidcarsSimilarProv() : bidcarsSearchProv(),
  };
}

const camryAsks: RawComp[] = [
  ask("camry-ask-1", "2021 Toyota Camry SE", 2021, "SE", 31240, 12, 21200, "2026-12-15"),
  ask("camry-ask-2", "2021 Toyota Camry SE", 2021, "SE", 36800, 28, 21500, "2026-12-12"),
  ask("camry-ask-3", "2021 Toyota Camry SE", 2021, "SE", 29900, 44, 21850, "2026-12-17"),
  ask("camry-ask-4", "2021 Toyota Camry SE", 2021, "SE", 38500, 61, 21950, "2026-12-09"),
  ask("camry-ask-5", "2021 Toyota Camry SE", 2021, "SE", 33100, 19, 22100, "2026-12-16"),
  ask("camry-ask-6", "2021 Toyota Camry SE", 2021, "SE", 35600, 52, 22450, "2026-12-11"),
  ask("camry-ask-7", "2020 Toyota Camry SE", 2020, "SE", 34000, 20, 19400, "2026-12-14"),
  ask("camry-ask-8", "2021 Toyota Camry XLE", 2021, "XLE", 35000, 15, 24900, "2026-12-13"),
  ask("camry-ask-9", "2021 Toyota Camry SE", 2021, "SE", 69000, 30, 18200, "2026-12-08"),
  ask("camry-ask-10", "2021 Toyota Camry SE", 2021, "SE", 32000, 140, 22800, "2026-12-10"),
  ask("camry-ask-11", "2021 Toyota Camry SE", 2021, "SE", 30000, 10, 31500, "2026-12-07"),
];

const camryEnded: RawComp[] = [
  ended("camry-end-1", "2021 Toyota Camry SE — front end", 2021, "SE", 35200, 9250, "2026-12-16", "FL", "Front end"),
  ended("camry-end-2", "2021 Toyota Camry SE — front end", 2021, "SE", 38400, 9600, "2026-12-14", "GA", "Front end"),
  ended("camry-end-3", "2021 Toyota Camry SE — front end", 2021, "SE", 41900, 9700, "2026-12-12", "TN", "Front end"),
  ended("camry-end-4", "2021 Toyota Camry SE — front end", 2021, "SE", 33800, 9800, "2026-12-11", "GA", "Front end"),
  ended("camry-end-5", "2021 Toyota Camry SE — front end", 2021, "SE", 40500, 9900, "2026-12-09", "AL", "Front end", { similar: true }),
  ended("camry-end-6", "2021 Toyota Camry SE — front end", 2021, "SE", 39000, 9100, "2026-12-13", "CA", "Front end"),
  ended("camry-end-7", "2021 Toyota Camry XLE — front end", 2021, "XLE", 37000, 10400, "2026-12-10", "GA", "Front end"),
  ended("camry-end-8", "2021 Toyota Camry SE — front end", 2021, "SE", 40000, 0, "2026-12-18", "GA", "Front end"),
];

const civicAsks: RawComp[] = [
  ask("civic-ask-1", "2020 Honda Civic EX", 2020, "EX", 52000, 10, 18200, "2026-12-15"),
  ask("civic-ask-2", "2020 Honda Civic EX", 2020, "EX", 45000, 22, 18600, "2026-12-13"),
  ask("civic-ask-3", "2020 Honda Civic EX", 2020, "EX", 50500, 35, 18900, "2026-12-17"),
  ask("civic-ask-4", "2020 Honda Civic EX", 2020, "EX", 47800, 18, 19300, "2026-12-10"),
  ask("civic-ask-5", "2020 Honda Civic EX", 2020, "EX", 44200, 58, 20100, "2026-12-08"),
  ask("civic-ask-6", "2020 Honda Civic EX", 2020, "EX", 49900, 40, 21800, "2026-12-16"),
  ask("civic-ask-7", "2019 Honda Civic EX", 2019, "EX", 49000, 20, 17200, "2026-12-12"),
  ask("civic-ask-8", "2020 Honda Civic LX", 2020, "LX", 48000, 15, 16900, "2026-12-14"),
  ask("civic-ask-9", "2020 Honda Civic EX", 2020, "EX", 78000, 30, 15900, "2026-12-09"),
  ask("civic-ask-10", "2020 Honda Civic EX", 2020, "EX", 47000, 110, 20900, "2026-12-11"),
];

const civicEnded: RawComp[] = [
  ended("civic-end-1", "2020 Honda Civic EX — rear end", 2020, "EX", 50000, 8000, "2026-12-16", "FL", "Rear end"),
  ended("civic-end-2", "2020 Honda Civic EX — rear end", 2020, "EX", 46000, 8100, "2026-12-14", "GA", "Rear end"),
  ended("civic-end-3", "2020 Honda Civic EX — rear end", 2020, "EX", 51000, 8200, "2026-12-12", "GA", "Rear end"),
  ended("civic-end-4", "2020 Honda Civic EX — rear end", 2020, "EX", 44000, 8300, "2026-12-11", "AL", "Rear end"),
  ended("civic-end-5", "2020 Honda Civic EX — rear end", 2020, "EX", 47000, 8500, "2026-12-09", "TN", "Rear end", { similar: true }),
  ended("civic-end-6", "2020 Honda Civic EX — rear end", 2020, "EX", 49000, 0, "2026-12-18", "GA", "Rear end"),
  ended("civic-end-7", "2020 Honda Civic EX — front end", 2020, "EX", 48500, 7900, "2026-12-13", "GA", "Front end"),
];

const rav4Asks: RawComp[] = [
  ask("rav4-ask-1", "2022 Toyota RAV4 XLE", 2022, "XLE", 24000, 14, 28600, "2026-12-15"),
  ask("rav4-ask-2", "2022 Toyota RAV4 XLE", 2022, "XLE", 21900, 31, 29100, "2026-12-13"),
  ask("rav4-ask-3", "2022 Toyota RAV4 XLE", 2022, "XLE", 23500, 22, 29400, "2026-12-16"),
  ask("rav4-ask-4", "2022 Toyota RAV4 XLE", 2022, "XLE", 20800, 47, 29800, "2026-12-11"),
  ask("rav4-ask-5", "2022 Toyota RAV4 XLE", 2022, "XLE", 23200, 38, 30200, "2026-12-09"),
  ask("rav4-ask-6", "2022 Toyota RAV4 XLE", 2022, "XLE", 22500, 60, 30700, "2026-12-08"),
  ask("rav4-ask-7", "2022 Toyota RAV4 LE", 2022, "LE", 23000, 18, 27400, "2026-12-10"),
];

const rav4Ended: RawComp[] = [
  ended("rav4-end-1", "2022 Toyota RAV4 XLE — water/flood", 2022, "XLE", 23000, 11200, "2026-12-15", "FL", "Water/Flood"),
  ended("rav4-end-2", "2022 Toyota RAV4 XLE — water/flood", 2022, "XLE", 21500, 11800, "2026-12-13", "GA", "Water/Flood"),
  ended("rav4-end-3", "2022 Toyota RAV4 XLE — water/flood", 2022, "XLE", 24200, 12100, "2026-12-11", "AL", "Water/Flood"),
  ended("rav4-end-4", "2022 Toyota RAV4 XLE — water/flood", 2022, "XLE", 22100, 12400, "2026-12-09", "TN", "Water/Flood", { similar: true }),
  ended("rav4-end-5", "2022 Toyota RAV4 XLE — water/flood", 2022, "XLE", 22800, 0, "2026-12-18", "GA", "Water/Flood"),
];

export interface PreviewLotFixture {
  lot: LotFacts;
  asks: RawComp[];
  ended: RawComp[];
}

export const PREVIEW_LOTS: PreviewLotFixture[] = [
  { lot: camryLot, asks: camryAsks, ended: camryEnded },
  { lot: civicLot, asks: civicAsks, ended: civicEnded },
  { lot: rav4Lot, asks: rav4Asks, ended: rav4Ended },
];

export const PREVIEW_BY_ID: Record<string, PreviewLotFixture> = Object.fromEntries(
  PREVIEW_LOTS.map((p) => [p.lot.lotId, p]),
);

export const PREVIEW_RUN_TITLE = "Wednesday Atlanta run";

export function previewCalls(lotIds?: string[]): ProvenanceCall[] {
  const calls: ProvenanceCall[] = [];
  const wanted = lotIds && lotIds.length ? new Set(lotIds) : null;
  for (const p of PREVIEW_LOTS) {
    if (wanted && !wanted.has(p.lot.lotId)) continue;
    calls.push({
      provider: "Bid.Cars",
      endpoint: "/get_listing_details",
      purpose: `Lot ${p.lot.lotId} facts`,
      priceUsd: 0.02,
      rows: 1,
      fetchedAt: PREVIEW_FETCHED_AT,
      cached: false,
      ok: true,
      preview: true,
    });
    calls.push({
      provider: "Bid.Cars",
      endpoint: "/search_listings",
      purpose: `${p.lot.model} ended-bid comps`,
      priceUsd: 0.01,
      rows: p.ended.length,
      fetchedAt: PREVIEW_FETCHED_AT,
      cached: true,
      ok: true,
      preview: true,
    });
    calls.push({
      provider: "Bid.Cars",
      endpoint: "/get_similar_lots",
      purpose: `Lot ${p.lot.lotId} similar lots`,
      priceUsd: 0.01,
      rows: 1,
      fetchedAt: PREVIEW_FETCHED_AT,
      cached: true,
      ok: true,
      preview: true,
    });
    calls.push({
      provider: "Carfax",
      endpoint: "/search_used_car_listings",
      purpose: `${p.lot.model} retail asks near ${p.lot.state}`,
      priceUsd: 0.01,
      rows: p.asks.length,
      fetchedAt: PREVIEW_FETCHED_AT,
      cached: true,
      ok: true,
      preview: true,
    });
  }
  return calls;
}

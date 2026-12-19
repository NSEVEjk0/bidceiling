import { usdFromCents } from "./format";

export interface ProgramValues {
  title: string;
  meta: string;
  note: string;
  lotCount: number;
  cashCapDollars: number;
  zip: string;
  marginPct: number;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
}

export function programValuesFor(input: {
  title: string;
  lotCount: number;
  cashCapDollars: number;
  marginPct: number;
  zip: string;
  reconDollars: number;
  titleHaircutPct: number;
  negHaircutPct: number;
}): ProgramValues {
  const money = usdFromCents(Math.round(input.cashCapDollars * 100));
  return {
    title: input.title,
    meta: `${input.lotCount} lot${input.lotCount === 1 ? "" : "s"} · ${money} cash cap · ${input.marginPct}% target margin · ZIP ${input.zip}`,
    note: "Copart non-licensed salvage profile · secured funds · live online bid",
    lotCount: input.lotCount,
    cashCapDollars: input.cashCapDollars,
    zip: input.zip,
    marginPct: input.marginPct,
    reconDollars: input.reconDollars,
    titleHaircutPct: input.titleHaircutPct,
    negHaircutPct: input.negHaircutPct,
  };
}

function q(value: string): string {
  return JSON.stringify(value);
}

export function buildProgram(values: ProgramValues): string {
  return [
    `$activeLot = ""`,
    `$showCard = false`,
    `$marginPct = ${values.marginPct}`,
    `$recon = ${values.reconDollars}`,
    `$titleHaircutPct = ${values.titleHaircutPct}`,
    `$negHaircutPct = ${values.negHaircutPct}`,
    `$rev = 0`,
    `$bidSeen = 0`,
    `root = $activeLot == "" ? runSheet : ($showCard ? auctionCard : lotBoard)`,
    `lots = Query("run_list", {rev: $rev}, {rows: []})`,
    `runSheet = BidDesk(${q(values.title)}, ${q(values.meta)}, @RunTotals(lots.rows, $marginPct, $recon, $titleHaircutPct, $negHaircutPct), @Each(lots.rows, "l", LotCard(l, @Evaluate(l, $marginPct, $recon, $titleHaircutPct, $negHaircutPct), @Set($activeLot, l.lotId))), ${q(values.note)})`,
    `activeRow = @FindLot(lots.rows, $activeLot)`,
    `activeBid = @Evaluate(activeRow, $marginPct, $recon, $titleHaircutPct, $negHaircutPct, $bidSeen)`,
    `panel = AssumptionPanel($marginPct, $recon, $titleHaircutPct, $negHaircutPct)`,
    `lock = Mutation("lock_bid", {lotId: $activeLot, marginPct: $marginPct, recon: $recon, titleHaircutPct: $titleHaircutPct, negHaircutPct: $negHaircutPct, bidSeen: $bidSeen})`,
    `lockBtn = ActionButton("Lock ceiling", Action([@Run(lock), @Set($showCard, true)]), "lock")`,
    `backToRun = Action([@Set($activeLot, ""), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)])`,
    `lotBoard = Board(activeRow, activeBid, panel, $bidSeen, $rev, [lockBtn], backToRun)`,
    `auctionCard = AuctionCard(lock.data, Action([@Set($showCard, false), @Set($activeLot, ""), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)]))`,
  ].join("\n");
}

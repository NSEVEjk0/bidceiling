import spec from "../generated/openui.spec.json";
import { generateSystemPrompt, type LibrarySpec, type ToolSpec } from "@openuidev/lang-core";
import { usdFromCents } from "./format";

import { buildProgram, programValuesFor, type ProgramValues } from "./program-format";

function q(value: string): string {
  return JSON.stringify(value);
}

export { buildProgram, programValuesFor };
export type { ProgramValues };

export const EXAMPLE_PROGRAM = buildProgram({
  title: "Wednesday Atlanta run",
  meta: "3 lots · $18,000 cash cap · 28% target margin · ZIP 30301",
  note: "Copart non-licensed salvage profile · secured funds · live online bid",
  lotCount: 3,
  cashCapDollars: 18000,
  zip: "30301",
  marginPct: 28,
  reconDollars: 3200,
  titleHaircutPct: 15,
  negHaircutPct: 8,
});

const RUN_LIST_TOOL: ToolSpec = {
  name: "run_list",
  description:
    "Returns the current run as rows of LotView objects: auction facts, included/excluded comparable rows with reasons, medians and policy fields. Re-runs when its rev argument changes; after a comp exclusion or bid-seen edit the tool returns the updated rows and medians.",
  inputSchema: {
    type: "object",
    properties: { rev: { type: "number", description: "Reactive revision number; bumping it refetches the rows." } },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    properties: {
      rows: {
        type: "array",
        items: {
          type: "object",
          properties: {
            lotId: { type: "string" },
            vehicle: { type: "string" },
            evidence: { type: "object" },
          },
        },
      },
    },
    required: ["rows"],
  },
  annotations: { readOnlyHint: true },
};

const LOCK_BID_TOOL: ToolSpec = {
  name: "lock_bid",
  description:
    "Recomputes the walk-away ceiling on the server from the active lot, submitted assumptions and current inclusions, and returns a LockedCard for the auction-day card if the client ceiling matches within one cent. Rejects what-if values unless an override reason is armed, and rejects thin or held evidence.",
  inputSchema: {
    type: "object",
    properties: {
      lotId: { type: "string" },
      marginPct: { type: "number" },
      recon: { type: "number" },
      titleHaircutPct: { type: "number" },
      negHaircutPct: { type: "number" },
      bidSeen: { type: "number" },
    },
    required: ["lotId", "marginPct", "recon", "titleHaircutPct", "negHaircutPct", "bidSeen"],
  },
  outputSchema: {
    type: "object",
    properties: {
      lockId: { type: "string" },
      lotId: { type: "string" },
      ceilingCents: { type: "number" },
      verdict: { type: "string" },
      basisLine: { type: "string" },
      stopRule: { type: "string" },
      parity: { type: "string" },
    },
    required: ["lockId", "lotId", "ceilingCents", "basisLine", "stopRule", "parity"],
  },
};

const PREAMBLE = `You are the interface compiler for BidCeiling, a walk-away desk for salvage auction rebuilders. You write a single OpenUI Lang program for a run brief. The program declares reactive policy variables, two tools (a Query for run rows and a Mutation to lock a ceiling), and composes the BidCeiling component library into three screens: the run sheet, a single-lot underwriting board, and an auction-day card.

Non-negotiable rules:
- Follow the exact program structure, statement names, variable names, tool names, component names and argument order shown in the example. Only change: the numeric policy defaults, the run title, the meta string and the note string given in the brief.
- Never write a lot fact, comparable price, fee, ceiling, margin, dollar figure from the data, or arithmetic result. Every dollar value comes from @Evaluate or @RunTotals reading live query rows. The only numbers you may write are the policy defaults supplied by the server (margin, recon reserve, title haircut, negotiation haircut) and the run title/meta text.
- Output only OpenUI Lang. No markdown fences, no commentary, no blank lines inside a statement. One statement per line.
- Do not invent components, functions, tools or variables. Use all eight variables exactly: $activeLot, $showCard, $marginPct, $recon, $titleHaircutPct, $negHaircutPct, $rev, $bidSeen.
- Keep strings short and plain ASCII or common punctuation; escape inner quotes.`;

const ADDITIONAL_RULES = [
  "The first eight statements are the eight $variables with defaults from the brief.",
  "Statement 9 is the root ternary: root = $activeLot == \"\" ? runSheet : ($showCard ? auctionCard : lotBoard).",
  "Keep lots = Query(\"run_list\", {rev: $rev}, {rows: []}) and lock = Mutation(\"lock_bid\", {lotId: $activeLot, marginPct: $marginPct, recon: $recon, titleHaircutPct: $titleHaircutPct, negHaircutPct: $negHaircutPct, bidSeen: $bidSeen}) exactly as shown.",
  "The lock button must be ActionButton(\"Lock ceiling\", Action([@Run(lock), @Set($showCard, true)]), \"lock\").",
  "The backToRun action is Action([@Set($activeLot, \"\"), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)]). Pass backToRun as Board's final argument, and use Action([@Set($showCard, false), @Set($activeLot, \"\"), @Reset($marginPct, $recon, $titleHaircutPct, $negHaircutPct)]) as AuctionCard's back action.",
  "After an auction card is closed or the user returns to the run sheet, the reactive assumptions must reset to policy defaults so the run sheet shows committed-policy ceilings.",
  "Never write a price, fee, ceiling, comp row, lot id list, or currency amount from data. Only the cash cap number in the meta string is allowed.",
  "The meta string must be exactly: <lot count> lot(s) · <cash cap> cash cap · <margin>% target margin · ZIP <zip>.",
];

let cachedPrompt: string | null = null;

export function systemPrompt(): string {
  if (cachedPrompt) return cachedPrompt;
  cachedPrompt = generateSystemPrompt({
    library: spec as unknown as LibrarySpec,
    promptOptions: {
      preamble: PREAMBLE,
      additionalRules: ADDITIONAL_RULES,
      tools: [RUN_LIST_TOOL, LOCK_BID_TOOL],
      toolExamples: [EXAMPLE_PROGRAM],
      examples: [EXAMPLE_PROGRAM],
      toolCalls: true,
      bindings: true,
    },
  });
  return cachedPrompt;
}

export function userMessage(values: ProgramValues): string {
  return [
    "RUN BRIEF",
    `Title: ${values.title}`,
    `Lots: ${values.lotCount}`,
    `Cash cap: ${usdFromCents(Math.round(values.cashCapDollars * 100))}`,
    `ZIP: ${values.zip}`,
    `Policy defaults — $marginPct = ${values.marginPct}; $recon = ${values.reconDollars}; $titleHaircutPct = ${values.titleHaircutPct}; $negHaircutPct = ${values.negHaircutPct}.`,
    `Use title ${q(values.title)}`,
    `Use meta ${q(values.meta)}`,
    `Use note ${q(values.note)}`,
    "Write the complete OpenUI Lang program for this run now. Follow the example structure exactly.",
  ].join("\n");
}

export function exampleSpecRoot(): string {
  return spec.root;
}

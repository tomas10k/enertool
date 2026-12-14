// Who owns the grid and who holds it up today: Grid 101 slides 21, 22, 24, 26 and 28.
import type { ModelKey } from "./gridModels";

/** r = regulated, m = market business, d = recent or pending deal, blank = not owned. */
export type Hold = "r" | "m" | "d" | "";

export interface Holding {
  /** G, T, W, D, R in order. */
  links: [Hold, Hold, Hold, Hold, Hold];
  where: string;
}

export interface BigPlayer {
  name: string;
  website: string;
  kind: string;
  /** Market cap in $B and total return this year, as of AS_OF. */
  capB: number;
  ytd: number;
  regions: Partial<Record<ModelKey, Holding | string>>;
}

export const PLAYERS_AS_OF = "Nov 27, 2026";

const R: Hold = "r";
const M: Hold = "m";
const D: Hold = "d";
const _: Hold = "";

export const BIG_PLAYERS: BigPlayer[] = [
  {
    name: "NextEra Energy",
    website: "nexteraenergy.com",
    kind: "Utility plus developer",
    capB: 178,
    ytd: 9,
    regions: {
      ercot: { links: [M, _, _, _, _], where: "TX: NEER plants" },
      rto_restructured: { links: [M, _, _, _, _], where: "Many states: NEER plants" },
      integrated: { links: [R, R, _, R, R], where: "FL (FPL)" },
    },
  },
  {
    name: "Southern Company",
    website: "southerncompany.com",
    kind: "Integrated utility",
    capB: 111,
    ytd: 12,
    regions: { integrated: { links: [R, R, _, R, R], where: "GA, AL, MS" } },
  },
  {
    name: "Duke Energy",
    website: "duke-energy.com",
    kind: "Integrated utility",
    capB: 103,
    ytd: 16,
    regions: {
      rto_restructured: { links: [_, R, _, R, _], where: "OH" },
      rto_integrated: { links: [R, R, _, R, R], where: "IN, KY" },
      integrated: { links: [R, R, _, R, R], where: "NC, SC, FL" },
    },
  },
  {
    name: "Constellation",
    website: "constellationenergy.com",
    kind: "Power producer",
    capB: 84,
    ytd: -32,
    regions: {
      ercot: { links: [M, _, M, _, M], where: "TX: Calpine" },
      rto_restructured: { links: [M, _, M, _, M], where: "IL, PA, NY plus Calpine East" },
      rto_integrated: { links: [M, _, M, _, _], where: "CA: Calpine" },
    },
  },
  {
    name: "American Electric Power",
    website: "aep.com",
    kind: "Integrated and wires utility",
    capB: 70,
    ytd: 14,
    regions: {
      ercot: { links: [_, R, _, R, _], where: "TX" },
      rto_restructured: { links: [_, R, _, R, _], where: "OH" },
      rto_integrated: { links: [R, R, _, R, R], where: "VA, WV, OK and 6 more" },
    },
  },
  {
    name: "Dominion Energy",
    website: "dominionenergy.com",
    kind: "Integrated utility",
    capB: 60,
    ytd: 19,
    regions: {
      ercot: "Being acquired by NextEra (pending, all stock, about $67B)",
      rto_restructured: { links: [M, _, M, _, _], where: "CT: Millstone" },
      rto_integrated: { links: [R, R, _, R, R], where: "VA, NC" },
      integrated: { links: [R, R, _, R, R], where: "SC" },
    },
  },
  {
    name: "Vistra",
    website: "vistracorp.com",
    kind: "Power producer",
    capB: 42,
    ytd: -24,
    regions: {
      ercot: { links: [M, _, M, _, M], where: "TX: TXU retail" },
      rto_restructured: { links: [D, _, M, _, M], where: "IL, OH, PA plus Cogentrix" },
      rto_integrated: { links: [M, _, M, _, _], where: "CA" },
    },
  },
];

/** Slide 24: requests arrive faster than any link can add capacity. */
export const VALVE = {
  stats: [
    { big: "2,061 GW", small: "of new plants waiting to connect" },
    { big: "5+ years", small: "typical wait from request to power" },
    { big: "Most", small: "of it will never be built" },
  ],
  gates: [
    { who: "Grid operator (RTO)", does: "Studies every new plant before it connects", eg: "PJM, MISO, ERCOT" },
    { who: "Wires utility", does: "Builds the hookup for every large new load", eg: "Oncor, Dominion" },
    { who: "State regulator", does: "Approves the plans, and decides who pays", eg: "State PSC, Virginia SCC" },
    { who: "Equipment makers", does: "Turbines ordered today ship in 2031 or later; big transformers take years", eg: "GE Vernova, Siemens Energy", newest: true },
  ],
  demand: "US retail sales grew 4% from 2005 to 2021, then jumped to 4,058 TWh by 2025.",
};

/** Slide 26: since 2025, three ways the rules moved, plus the law. Facts live in learn_facts (weekly check, owner approves). */
export type LaneKey = "pay" | "bring" | "flex" | "law";

export const TODAY_LANES: { key: Exclude<LaneKey, "law">; title: string; sub: string; tone: "bad" | "rto" | "utility" }[] = [
  { key: "pay", title: "Pay your own way", sub: "States moved grid costs and risk onto big loads", tone: "bad" },
  { key: "bring", title: "Bring your own power", sub: "Encouraged everywhere, required nowhere", tone: "rto" },
  { key: "flex", title: "Connect faster if you flex", sub: "Washington sets the rules; flexible loads go first", tone: "utility" },
];

export const LANE_KEYS: LaneKey[] = ["pay", "bring", "flex", "law"];

export interface LearnFact {
  id: string;
  lane: LaneKey;
  sort_order: number;
  when_label: string;
  who: string;
  what: string;
  source_label: string | null;
  source_url: string | null;
  checked_at: string | null;
}

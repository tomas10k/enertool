// The four market models and the data center check in, from Grid 101 slides 14 to 19 and 23.
import type { Chain } from "./grid";

export type ModelKey = "ercot" | "rto_restructured" | "rto_integrated" | "integrated";

export interface GridModel {
  key: ModelKey;
  name: string;
  where: string;
  /** The two questions that sort every region. */
  rto: boolean;
  brokenUp: boolean;
  chain: Chain;
  steps: { title: string; text: string }[];
  works: { title: string; text: string }[];
  sticks: { title: string; text: string }[];
  /** Largest operating companies, by role. */
  players: { role: string; names: string }[];
}

export const MODELS: GridModel[] = [
  {
    key: "ercot",
    name: "ERCOT",
    where: "Most of Texas",
    rto: true,
    brokenUp: true,
    chain: [
      { owner: "independent", label: "Independent generators", reg: "Texas PUC" },
      { owner: "rto", label: "ERCOT runs; utilities own", reg: "Texas PUC; FERC only for reliability" },
      { owner: "rto", label: "Energy only market", reg: "Texas PUC" },
      { owner: "utility", label: "Wires utility", reg: "Texas PUC" },
      { owner: "independent", label: "Retail providers", reg: "Texas PUC" },
    ],
    steps: [
      { title: "Plants bid", text: "Plants offer power; the cheapest run." },
      { title: "Paid once", text: "Only for energy sold; no capacity payments." },
      { title: "ERCOT connects fast", text: "New plants hook up quickly; congestion is managed afterward." },
      { title: "You pick a provider", text: "Retail providers compete; wires utilities deliver." },
    ],
    works: [
      { title: "Fast to build", text: "Supply can follow demand." },
      { title: "One state, quick rules", text: "Texas passed SB 6 on large loads in a single session." },
      { title: "Price spikes pay flexibility", text: "Batteries and loads that can cut back earn the most." },
    ],
    sticks: [
      { title: "Crowded large load queue", text: "About 205 GW requested, mostly data centers." },
      { title: "Revenue risk", text: "No capacity payments, so returns ride on rare price spikes." },
      { title: "Little backup", text: "Few links to other grids, as Winter Storm Uri showed in 2021." },
    ],
    players: [
      { role: "Wires", names: "Oncor, CenterPoint" },
      { role: "Retail and plants", names: "TXU (Vistra), Reliant (NRG), Constellation (Calpine plants)" },
      { role: "Public power", names: "CPS Energy (San Antonio)" },
    ],
  },
  {
    key: "rto_restructured",
    name: "RTO, restructured",
    where: "PJM east, Illinois, Ohio, New York, New England",
    rto: true,
    brokenUp: true,
    chain: [
      { owner: "independent", label: "Independent generators", reg: "FERC (sales)" },
      { owner: "rto", label: "Utility owns; RTO runs", reg: "FERC" },
      { owner: "rto", label: "Energy plus capacity market", reg: "FERC" },
      { owner: "utility", label: "Wires utility", reg: "State PSC" },
      { owner: "independent", label: "Suppliers or default service", reg: "State PSC" },
    ],
    steps: [
      { title: "Plants bid", text: "The RTO runs the cheapest plants first." },
      { title: "Paid twice", text: "For energy, plus capacity for being there at peak (PJM, MISO, New York, New England)." },
      { title: "RTO plans", text: "It studies every hookup and plans the big lines." },
      { title: "Utility delivers", text: "The wires utility brings power to you." },
    ],
    works: [
      { title: "Open entry", text: "Anyone can build a plant and bid." },
      { title: "One big pool", text: "Many states share plants and reserves." },
      { title: "Public prices", text: "Every hour has a visible price." },
    ],
    sticks: [
      { title: "Long queues", text: "Years of studies before a plant connects." },
      { title: "Demand outran supply", text: "Capacity prices jumped as data centers arrived." },
      { title: "Slow rule changes", text: "Many states and members must agree." },
    ],
    players: [
      { role: "Wires", names: "ComEd (Exelon), Con Edison, PSEG" },
      { role: "Plants", names: "Constellation (nuclear fleet), Vistra (gas, Cogentrix)" },
      { role: "Public power", names: "LIPA" },
    ],
  },
  {
    key: "rto_integrated",
    name: "RTO, integrated",
    where: "Most of MISO and SPP, Virginia, California",
    rto: true,
    brokenUp: false,
    chain: [
      { owner: "utility", label: "Utility plants", reg: "State PSC" },
      { owner: "rto", label: "Utility owns; RTO runs", reg: "FERC" },
      { owner: "rto", label: "RTO market", reg: "FERC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
    ],
    steps: [
      { title: "Utility plans", text: "A resource plan the state approves." },
      { title: "RTO studies", text: "The RTO checks each new plant against the grid." },
      { title: "Plants bid", text: "Utility plants still bid into the RTO market." },
      { title: "Utility serves you", text: "One company, one tariff." },
    ],
    works: [],
    sticks: [],
    players: [
      { role: "Integrated utilities", names: "PG&E, Southern California Edison, Dominion (Virginia)" },
      { role: "Public power", names: "Mostly small co ops and city utilities" },
    ],
  },
  {
    key: "integrated",
    name: "Integrated, no RTO",
    where: "Southeast and most of the West",
    rto: false,
    brokenUp: false,
    chain: [
      { owner: "utility", label: "Utility plants, some IPPs", reg: "State PSC" },
      { owner: "utility", label: "Utility, open access tariff", reg: "FERC" },
      { owner: "utility", label: "Contracts between utilities", reg: "FERC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
    ],
    steps: [
      { title: "Utility forecasts", text: "Projects demand in a long term resource plan." },
      { title: "PSC approves", text: "The state signs off on new plants and rates." },
      { title: "Utility builds or buys", text: "Owns most plants; contracts some from IPPs." },
      { title: "Utility serves you", text: "One company, one tariff, no supplier choice." },
    ],
    works: [
      { title: "One counterparty", text: "A data center negotiates with a single utility." },
      { title: "Can commit big", text: "A regulated return lets it build plants for new load." },
      { title: "Predictable tariffs", text: "Rates change through public, scheduled cases." },
    ],
    sticks: [
      { title: "Regulatory speed", text: "New plants wait for the resource plan and PSC approval." },
      { title: "One gatekeeper", text: "Outside developers need the utility or state on board." },
      { title: "Tighter terms", text: "Georgia Power can require minimum bills above 100 MW." },
    ],
    players: [
      { role: "Integrated utilities", names: "FPL (NextEra), Duke Energy, Georgia Power (Southern)" },
      { role: "Public power", names: "TVA, LADWP, SRP" },
    ],
  },
];

/** Slide 18 and 19: one data center, 500 MW by 2029, four regions. Tap a cell to check yourself. */
export const CHECK_IN = {
  questions: [
    "Who do they call first?",
    "Who approves the new power plants?",
    "Who pays if they leave after three years?",
    "Can they build their own power on site?",
  ],
  answers: {
    ercot: ["Wires utility, then ERCOT", "Nobody: prices decide", "The developer (SB 6)", "Yes, common"],
    rto_restructured: ["Wires utility, plus a supplier", "The market; RTO studies", "Others, unless tariffs shift it", "Contested at FERC"],
    rto_integrated: ["The utility, then the RTO", "State PSC, plus RTO study", "Others, unless state terms", "Only with the utility"],
    integrated: ["The utility. One call.", "State PSC, via resource plan", "Others, unless minimum bills", "Only with the utility"],
  } satisfies Record<ModelKey, string[]>,
  pattern: "More market, more risk on the developer. More utility, more risk on other customers.",
};

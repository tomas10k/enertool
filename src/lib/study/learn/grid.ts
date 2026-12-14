// Grid basics for Learn, drawn from Tomas's Grid 101 deck (BERC, Nov 2026).
// Content data: edit the words here; components only draw them.
import { SRC, type Source } from "./sources";

export type Owner = "utility" | "independent" | "rto" | "none";
export type Badge = "new" | "changed" | "ended";

export interface ChainLink {
  /** Who owns or runs this link. */
  owner: Owner;
  label: string;
  /** Who regulates it. */
  reg: string;
  badge?: Badge;
}

/** Generation, Transmission, Wholesale market, Distribution, Retail. */
export type Chain = [ChainLink, ChainLink, ChainLink, ChainLink, ChainLink];

export const LINKS = [
  { key: "G", name: "Generation", plain: "Power plants" },
  { key: "T", name: "Transmission", plain: "High voltage lines" },
  { key: "W", name: "Wholesale", plain: "Where power is traded" },
  { key: "D", name: "Distribution", plain: "Local wires" },
  { key: "R", name: "Retail", plain: "Who bills you" },
] as const;

export const OWNER_LABEL: Record<Owner, string> = {
  utility: "Utility",
  independent: "Independent company",
  rto: "ISO or RTO",
  none: "Does not exist yet",
};

/** The 1935 bright line: Washington takes the highway, states keep the streets. */
export const BRIGHT_LINE: Chain = [
  { owner: "utility", label: "Power plants", reg: "State" },
  { owner: "utility", label: "High voltage lines", reg: "FERC" },
  { owner: "utility", label: "Wholesale sales", reg: "FERC" },
  { owner: "utility", label: "Local wires", reg: "State" },
  { owner: "utility", label: "Your rates", reg: "State" },
];

export interface HistoryStep {
  years: string;
  title: string;
  chain: Chain;
  /** Short dated facts, read top to bottom. */
  facts: string[];
  hook: string;
  sources: Source[];
}

export const HISTORY: HistoryStep[] = [
  {
    years: "1882 to 1935",
    title: "Local monopolies",
    chain: [
      { owner: "utility", label: "Utility", reg: "City, then state" },
      { owner: "utility", label: "Utility", reg: "City, then state" },
      { owner: "none", label: "No market", reg: "Nobody" },
      { owner: "utility", label: "Utility", reg: "City, then state" },
      { owner: "utility", label: "Utility", reg: "City, then state" },
    ],
    facts: [
      "1882: Edison opens Pearl Street Station in Manhattan, the first central power plant in the US. The same year J.P. Morgan's house becomes the first home lit by electricity, from its own generator.",
      "1892: Samuel Insull, Edison's former secretary, takes over Chicago Edison. He builds ever bigger plants and sells power around the clock (streetcars by day, homes at night), so each plant runs more hours and every kWh gets cheaper.",
      "1907: Wisconsin and New York create state utility commissions. The deal, which Insull backed: one company per area, in exchange for rates the state sets.",
      "1920s: holding companies stack on top of each other with borrowed money. By the early 1930s a handful of them control most of the industry.",
      "1927: the Supreme Court's Attleboro ruling bars states from regulating power sold across state lines. Nobody can regulate it: the Attleboro gap.",
      "1932: Insull's empire collapses in the Depression, wiping out hundreds of thousands of small investors.",
    ],
    hook: "A monopoly in exchange for regulated rates.",
    sources: [SRC.pearlStreet, SRC.insull, SRC.hirsh, SRC.attleboro],
  },
  {
    years: "1935 to 1977",
    title: "The federal line",
    chain: [
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "FPC (now FERC)", badge: "new" },
      { owner: "utility", label: "Utility to utility", reg: "FPC (now FERC)", badge: "new" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
    ],
    facts: [
      "1935: the Public Utility Holding Company Act lets the SEC break up the holding company pyramids. Each group must shrink to one connected system.",
      "1935: the Federal Power Act fills the Attleboro gap. The Federal Power Commission now regulates high voltage lines and wholesale sales between states.",
      "States keep the rest: approving power plants, the local wires and the rates you pay.",
      "1933 to 1936: the TVA and rural electrification bring power to farms through public power and co ops.",
      "1935 to about 1970: utilities build ever bigger plants and prices keep falling.",
      "1977: the Federal Power Commission becomes FERC, inside the new Department of Energy.",
    ],
    hook: "Washington regulates the highway; states regulate the streets.",
    sources: [SRC.fpa, SRC.hirsh],
  },
  {
    years: "1978 to 1992",
    title: "Opening generation",
    chain: [
      { owner: "independent", label: "Utility plus independents", reg: "State PSC", badge: "changed" },
      { owner: "utility", label: "Utility", reg: "FERC" },
      { owner: "utility", label: "Utility buys from IPPs", reg: "FERC", badge: "changed" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
    ],
    facts: [
      "1970s: oil shocks and nuclear cost overruns push rates up, and bigger plants stop getting cheaper.",
      "1978: PURPA makes utilities buy power from small independent plants (cogeneration and renewables) at the cost the utility avoids by not building its own.",
      "1980s: independent producers show they can build plants faster and cheaper than many utilities.",
      "1992: the Energy Policy Act lets anyone build a plant to sell wholesale, and lets FERC order utilities to carry that power on their lines.",
    ],
    hook: "First crack: anyone can build a plant.",
    sources: [SRC.purpa, SRC.epact1992, SRC.hirsh],
  },
  {
    years: "1996 to 2000",
    title: "Opening the wires",
    chain: [
      { owner: "independent", label: "Utility plus independents", reg: "State PSC" },
      { owner: "rto", label: "Utility owns, RTO runs", reg: "FERC", badge: "changed" },
      { owner: "rto", label: "RTO market", reg: "FERC", badge: "new" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
    ],
    facts: [
      "The problem: utilities still own the lines, and they favor their own plants.",
      "1996: FERC Order 888 makes every utility publish one open access tariff: the same toll for its own plants and everyone else's.",
      "1996 to 1999: the first independent operators start running grids: ERCOT (1996), PJM and ISO New England (1997), California (1998), New York (1999).",
      "1999: FERC Order 2000 asks utilities to hand their lines to regional transmission organizations (RTOs), which run the grid but own no plants. Joining stays voluntary.",
    ],
    hook: "Same toll for all, then a referee that owns no cars.",
    sources: [SRC.order888, SRC.order2000],
  },
  {
    years: "1996 to 2001",
    title: "States restructure",
    chain: [
      { owner: "independent", label: "Independent generators", reg: "FERC (sales)", badge: "changed" },
      { owner: "rto", label: "Utility owns, RTO runs", reg: "FERC" },
      { owner: "rto", label: "RTO market", reg: "FERC" },
      { owner: "utility", label: "Wires utility", reg: "State PSC" },
      { owner: "independent", label: "Retail suppliers", reg: "State PSC", badge: "new" },
    ],
    facts: [
      "1996 to 2000: about two dozen states pass laws to break up their utilities: sell the plants, keep the wires, let customers pick a supplier.",
      "1996: California goes first, and makes its utilities buy at daily market prices.",
      "2000 to 2001: a dry year, tight supply and traders such as Enron gaming the market push California's wholesale prices up about tenfold. Rolling blackouts follow, and PG&E goes bankrupt in April 2001.",
      "After the crisis several states suspend their plans, and no new state restructures.",
    ],
    hook: "California's crisis froze the map.",
    sources: [SRC.eiaRestructuring, SRC.fercWest],
  },
  {
    years: "2000 to today",
    title: "Two models",
    chain: [
      { owner: "independent", label: "Independents or utility", reg: "FERC or state" },
      { owner: "rto", label: "RTO runs, or utility", reg: "FERC" },
      { owner: "rto", label: "RTO market, or contracts", reg: "FERC" },
      { owner: "utility", label: "Utility", reg: "State PSC" },
      { owner: "utility", label: "Suppliers or utility", reg: "State PSC" },
    ],
    facts: [
      "2005: after the 2003 Northeast blackout, the Energy Policy Act makes NERC reliability rules mandatory, enforced by FERC. It also repeals the 1935 holding company law.",
      "2005 to 2014: MISO (2005) and SPP (2014) launch full wholesale markets; the West gets a shared real time market in 2014.",
      "2011: FERC Order 1000 makes each region plan new lines together.",
      "2023: FERC Order 2023 moves plant hookups from first come, first served to studies in batches.",
      "Today two questions sort every region: does an RTO run the grid, and did the state break up its utility?",
    ],
    hook: "Two questions: RTO or not, broken up or not.",
    sources: [SRC.epact2005, SRC.order1000, SRC.order2023],
  },
];

/** Order 888 and 2000 as a road: who owns it, who drives on it, who sets the toll. */
export const ROAD = [
  { year: "1992", law: "Energy Policy Act", line: "The utility owns the road and its own cars go first.", gate: "utility" },
  { year: "1996", law: "FERC Order 888", line: "Same toll for every car: an open access tariff.", gate: "toll" },
  { year: "1999", law: "FERC Order 2000", line: "An RTO runs the road but owns no cars.", gate: "rto" },
] as const;

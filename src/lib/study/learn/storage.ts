// Storage for Learn: the nine technologies on one duration ladder, from the seed
// workbook's storage sheet and the BET Long Duration Storage deck (Haas, Dec 2026).
// Slugs match content/study/concepts.csv, which holds the words for each card.

export type Family = "electrochemical" | "flow" | "mechanical" | "thermal";

export interface StorageTech {
  slug: string;
  name: string;
  family: Family;
  /** Typical discharge duration at full power, in hours. */
  hours: [number, number];
  /** Round trip efficiency, percent. Thermal is heat to heat. */
  rte: [number, number];
  heatOut?: boolean;
  /** Technology readiness, 1 to 9. 9 = proven in commercial operation, which lenders finance. */
  trl: number;
  status: string;
  flagship: string;
}

export const FAMILY_LABEL: Record<Family, string> = {
  electrochemical: "Battery",
  flow: "Flow battery",
  mechanical: "Mechanical",
  thermal: "Thermal",
};

export const TECHS: StorageTech[] = [
  { slug: "lithium_ion_lfp", name: "Lithium ion (LFP)", family: "electrochemical", hours: [1, 4], rte: [85, 90], trl: 9, status: "Proven at GW scale", flagship: "Tesla Megapack and Fluence systems across CAISO and ERCOT" },
  { slug: "sodium_ion", name: "Sodium ion", family: "electrochemical", hours: [2, 8], rte: [85, 90], trl: 7, status: "Pilots; first commercial projects from 2027", flagship: "Peak Energy: up to 4.75 GWh for Jupiter Power, 2027 to 2030" },
  { slug: "zinc_hybrid_cathode", name: "Zinc (hybrid cathode)", family: "electrochemical", hours: [4, 16], rte: [70, 76], trl: 8, status: "Commercial, scaling", flagship: "Eos: backlog of about 3.4 GWh (Q2 2026)" },
  { slug: "vanadium_flow", name: "Vanadium flow", family: "flow", hours: [4, 12], rte: [65, 75], trl: 8, status: "Commercial, mostly in China", flagship: "TerraFlow 9.6 MW / 48 MWh in Bellville, Texas" },
  { slug: "iron_flow", name: "Iron flow", family: "flow", hours: [6, 16], rte: [60, 70], trl: 7, status: "Early commercial", flagship: "SRP and Google: 5 MW / 50 MWh, aimed for Dec 2027" },
  { slug: "pumped_hydro", name: "Pumped hydro", family: "mechanical", hours: [8, 24], rte: [70, 80], trl: 9, status: "Proven at GW scale", flagship: "Bath County, Virginia (Dominion), about 3 GW" },
  { slug: "compressed_air_advanced", name: "Compressed air", family: "mechanical", hours: [8, 24], rte: [55, 65], trl: 7, status: "First large projects in development", flagship: "Hydrostor Willow Rock, California: about 500 MW / 4 GWh" },
  { slug: "thermal_storage_heat_out", name: "Thermal (heat out)", family: "thermal", hours: [8, 100], rte: [90, 97], heatOut: true, trl: 8, status: "Commercial", flagship: "Rondo 100 MWh heat battery; Antora 5 GWh at a POET plant" },
  { slug: "iron_air", name: "Iron air", family: "electrochemical", hours: [90, 110], rte: [40, 50], trl: 7, status: "First commercial project ramping", flagship: "Great River Energy, Minnesota: 1.5 MW / 150 MWh" },
];

export interface StorageJob {
  key: string;
  label: string;
  /** Hours the job needs at full power. */
  hours: number;
  heat?: boolean;
  /** Only proven tech (TRL 9) counts: lenders must finance it today. */
  bankable?: boolean;
  why: string;
}

export const JOBS: StorageJob[] = [
  { key: "peak", label: "4 hour evening peak, financed today", hours: 4, bankable: true, why: "Proven at scale and cheapest for 2 to 4 hours, so lenders finance it. That is why LFP fills ERCOT and CAISO." },
  { key: "overnight", label: "Overnight, about 10 hours", hours: 10, why: "Past 4 hours lithium ion gets expensive. Flow, zinc and the mechanical options size energy cheaply." },
  { key: "multiday", label: "A 5 day wind lull", hours: 100, why: "Only iron air is built for about 100 hours; it trades efficiency for very cheap materials." },
  { key: "heat", label: "Factory heat from midday solar", hours: 12, heat: true, why: "Heat in, heat out keeps over 90%. Turning stored heat back into electricity would lose most of it." },
];

export function fitsJob(t: StorageTech, job: StorageJob): boolean {
  if (job.heat) return !!t.heatOut;
  if (t.heatOut) return false;
  if (job.bankable && t.trl < 9) return false;
  return t.hours[0] <= job.hours && job.hours <= t.hours[1];
}

/** Ladder scale: log hours from 1 to 200, as a 0 to 1 position. */
export const LADDER_MIN = 1;
export const LADDER_MAX = 200;
export function ladderX(hours: number): number {
  const h = Math.min(LADDER_MAX, Math.max(LADDER_MIN, hours));
  return Math.log(h / LADDER_MIN) / Math.log(LADDER_MAX / LADDER_MIN);
}

/** CAISO net load on its lowest day, GW by hour (BTU Analytics via the BET deck): the duck. */
export const DUCK = {
  y2018: [19, 18, 17, 16.5, 16, 16, 15.5, 13, 11, 10, 9, 8, 7.5, 7.5, 7.5, 8, 9, 13, 18, 20, 19.5, 19, 18, 17],
  y2025: [19, 18.5, 17, 16.5, 16, 16.5, 15, 9, 6, 1, -1, -3, -3.5, -4, -4.2, -4, -2, 2, 12, 19, 19.7, 19.5, 18.5, 17.5],
};

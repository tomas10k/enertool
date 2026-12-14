// Sources cited on the Learn pages. A url only where the page was checked to load;
// sites that block automated checks (FERC, Congress) are cited by name.

export interface Source {
  label: string;
  url?: string;
}

export const SRC = {
  gridDeck: { label: "Grid 101 deck (BERC, Nov 2026)" },
  betDeck: { label: "BET Long Duration Storage deck (Haas, Dec 2026)" },
  hirsh: { label: "Richard Hirsh, Power Loss (MIT Press, 1999)" },
  pearlStreet: { label: "IEEE ETHW: Pearl Street Station", url: "https://ethw.org/Pearl_Street_Station" },
  insull: { label: "IEEE ETHW: Samuel Insull", url: "https://ethw.org/Samuel_Insull" },
  attleboro: { label: "US Supreme Court, Attleboro, 273 U.S. 83 (1927)" },
  fpa: { label: "Federal Power Act, 16 U.S.C. 824", url: "https://www.law.cornell.edu/uscode/text/16/824" },
  purpa: { label: "PURPA (1978) and FERC's qualifying facility rules" },
  epact1992: { label: "Energy Policy Act of 1992" },
  order888: { label: "FERC Order 888 (1996)" },
  order2000: { label: "FERC Order 2000 (1999)" },
  eiaRestructuring: { label: "EIA: Status of electricity restructuring by state", url: "https://www.eia.gov/electricity/policies/restructuring/" },
  fercWest: { label: "FERC Final Report on Price Manipulation in Western Markets (2003)" },
  epact2005: { label: "Energy Policy Act of 2005" },
  order1000: { label: "FERC Order 1000 (2011)" },
  order2023: { label: "FERC Order 2023 (2023)" },
  caisoDuck: { label: "CAISO: What the duck curve tells us", url: "https://www.caiso.com/documents/flexibleresourceshelprenewables_fastfacts.pdf" },
  pnnl: { label: "PNNL Energy Storage Cost and Performance Assessment", url: "https://www.pnnl.gov/projects/esgc-cost-performance" },
  iea: { label: "IEA, Batteries and Secure Energy Transitions (2024)", url: "https://www.iea.org/reports/batteries-and-secure-energy-transitions" },
  lazard: { label: "Lazard, Levelized Cost of Energy+", url: "https://www.lazard.com/research-insights/levelized-cost-of-energyplus/" },
  liftoff: { label: "DOE, Pathways to Commercial Liftoff: Long Duration Storage (2023)" },
  mit: { label: "MIT Energy Initiative, The Future of Energy Storage (2022)" },
  nrelAtb: { label: "NREL Annual Technology Baseline: utility scale batteries" },
  doePumped: { label: "DOE: Pumped storage hydropower", url: "https://www.energy.gov/eere/water/pumped-storage-hydropower" },
  bathCounty: { label: "Dominion: Bath County Pumped Storage", url: "https://www.dominionenergy.com/projects-and-facilities/hydroelectric-power-facilities-and-projects/bath-county-pumped-storage-station" },
  form: { label: "Form Energy: iron air technology", url: "https://formenergy.com/technology/battery-technology/" },
  eos: { label: "Eos Energy: technology", url: "https://www.eose.com/technology/" },
  invinity: { label: "Invinity: vanadium flow batteries", url: "https://www.invinity.com/vanadium-flow-batteries/" },
  hydrostor: { label: "Hydrostor: technology", url: "https://www.hydrostor.ca/technology/" },
  rondo: { label: "Rondo Energy", url: "https://rondo.com/" },
  antora: { label: "Antora Energy", url: "https://antora.energy/" },
  peak: { label: "Peak Energy", url: "https://www.peakenergy.com/" },
  ess: { label: "ESS Inc: iron flow chemistry" },
} satisfies Record<string, Source>;

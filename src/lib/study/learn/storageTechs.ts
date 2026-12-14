// How each storage technology works, who builds it, and where the facts come from.
// Keyed by the slugs in storage.ts TECHS (and content/study/concepts.csv).
import { SRC, type Source } from "./sources";

export type Diagram = "cell" | "plating" | "flow" | "hydro" | "air" | "heat" | "ironair";

export interface Maker {
  name: string;
  website: string;
  /** Slug in our company tracker, when we track it: links to its profile. */
  slug?: string;
}

export interface TechHow {
  diagram: Diagram;
  /** Short symbol drawn in the diagram (Li+, Na+, Zn, V, Fe). */
  ion?: string;
  charge: string;
  store: string;
  discharge: string;
  bestFor: string;
  catch: string;
  makers: Maker[];
  sources: Source[];
}

export const HOW: Record<string, TechHow> = {
  lithium_ion_lfp: {
    diagram: "cell",
    ion: "Li+",
    charge: "Lithium ions leave the iron phosphate side and pack into graphite.",
    store: "The ions sit in the graphite, like water held uphill.",
    discharge: "The ions flow back, and electrons flow out through the grid.",
    bestFor: "1 to 4 hours, cycled every day, answering in milliseconds.",
    catch: "Fades with cycling, and most cells come from China. LFP is the safer, cobalt free chemistry.",
    makers: [
      { name: "CATL", website: "catl.com" },
      { name: "BYD", website: "byd.com" },
      { name: "Tesla Megapack", website: "tesla.com" },
      { name: "Fluence", website: "fluenceenergy.com" },
    ],
    sources: [SRC.iea, SRC.nrelAtb, SRC.lazard],
  },
  sodium_ion: {
    diagram: "cell",
    ion: "Na+",
    charge: "The same rocking chair as lithium ion, but the ions are sodium, from common salt.",
    store: "Sodium ions sit in a hard carbon electrode.",
    discharge: "The ions swing back, and electrons flow out.",
    bestFor: "2 to 8 hours where cost, safety and cold weather matter more than weight.",
    catch: "Stores less energy per kilo, and the supply chain outside China is still small.",
    makers: [
      { name: "CATL", website: "catl.com" },
      { name: "BYD", website: "byd.com" },
      { name: "Peak Energy", website: "peakenergy.com", slug: "peak-energy" },
    ],
    sources: [SRC.iea, SRC.peak],
  },
  zinc_hybrid_cathode: {
    diagram: "plating",
    ion: "Zn",
    charge: "Zinc comes out of a water based liquid and plates onto the electrode.",
    store: "The energy sits in that thin layer of zinc metal.",
    discharge: "The zinc dissolves back into the liquid and releases electrons.",
    bestFor: "4 to 16 hours where fire risk rules out lithium.",
    catch: "Lower efficiency, and one main supplier still scaling its factories.",
    makers: [{ name: "Eos Energy", website: "eose.com" }],
    sources: [SRC.eos, SRC.pnnl],
  },
  vanadium_flow: {
    diagram: "flow",
    ion: "V",
    charge: "Pumps push two vanadium liquids through a stack. A membrane keeps them apart while the current charges them.",
    store: "The charged liquids wait in tanks. Bigger tanks, more hours; a bigger stack, more MW.",
    discharge: "The liquids flow back through the stack and give up electrons.",
    bestFor: "4 to 12 hours with many cycles over 20+ years and little fade.",
    catch: "Vanadium prices swing, and pumps and tanks cost space and efficiency.",
    makers: [
      { name: "Rongke Power", website: "rongkepower.com" },
      { name: "Sumitomo Electric", website: "sumitomoelectric.com" },
      { name: "Invinity", website: "invinity.com" },
    ],
    sources: [SRC.pnnl, SRC.invinity, SRC.liftoff],
  },
  iron_flow: {
    diagram: "flow",
    ion: "Fe",
    charge: "Iron in a salt water liquid plates onto the electrode inside the stack.",
    store: "Plated iron in the stack, charged liquid in the tanks.",
    discharge: "The iron dissolves back and releases electrons.",
    bestFor: "6 to 16 hours with cheap, nontoxic materials.",
    catch: "Lower efficiency, and only a few projects running.",
    makers: [{ name: "ESS Inc", website: "essinc.com" }],
    sources: [SRC.ess, SRC.pnnl],
  },
  pumped_hydro: {
    diagram: "hydro",
    charge: "Cheap power pumps water from a low reservoir to a high one.",
    store: "The water waits uphill.",
    discharge: "The water falls back down through turbines.",
    bestFor: "8 to 24 hours at GW scale, for 50+ years. Most of the world's stored energy today.",
    catch: "Needs the right hills and water, and about a decade to permit and build.",
    makers: [
      { name: "Dominion (Bath County)", website: "dominionenergy.com" },
      { name: "TVA (Raccoon Mountain)", website: "tva.com" },
      { name: "Voith", website: "voith.com" },
      { name: "Andritz", website: "andritz.com" },
    ],
    sources: [SRC.doePumped, SRC.bathCounty],
  },
  compressed_air_advanced: {
    diagram: "air",
    charge: "A compressor pushes air into an underground cavern, and the heat of compression is saved.",
    store: "Air under pressure, plus a tank of saved heat.",
    discharge: "The saved heat warms the air again as it spins a turbine.",
    bestFor: "8 to 24 hours at hundreds of MW.",
    catch: "Needs a cavern or a dug one. The two older plants (Germany 1978, Alabama 1991) burn gas instead of saving the heat.",
    makers: [
      { name: "Hydrostor", website: "hydrostor.ca" },
      { name: "Corre Energy", website: "corre.energy" },
    ],
    sources: [SRC.hydrostor, SRC.pnnl],
  },
  thermal_storage_heat_out: {
    diagram: "heat",
    charge: "Electric heaters warm bricks or carbon blocks to well over 1,000°C with cheap midday power.",
    store: "Insulation holds the heat for hours or days.",
    discharge: "Air blown through the hot blocks delivers steam or hot air to a factory.",
    bestFor: "Factory heat from cheap solar: one of the largest energy uses that is hard to electrify.",
    catch: "Turning the heat back into electricity would lose most of it.",
    makers: [
      { name: "Rondo Energy", website: "rondo.com", slug: "rondo-energy" },
      { name: "Antora Energy", website: "antora.energy", slug: "antora-energy" },
      { name: "Kraftblock", website: "kraftblock.com" },
    ],
    sources: [SRC.rondo, SRC.antora, SRC.liftoff],
  },
  iron_air: {
    diagram: "ironair",
    ion: "Fe",
    charge: "Electricity turns rust back into iron by stripping out the oxygen.",
    store: "The energy sits in fresh iron pellets.",
    discharge: "The iron rusts again by breathing air, and releases electrons.",
    bestFor: "About 100 hours: the multi day lulls when wind and sun both drop.",
    catch: "Less than half comes back, and the first projects are just starting.",
    makers: [{ name: "Form Energy", website: "formenergy.com", slug: "form-energy" }],
    sources: [SRC.form, SRC.liftoff],
  },
};

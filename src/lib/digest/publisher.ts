// The original publisher of a story, from its link: a newsletter that cites the WSJ
// gets credited to the WSJ, the source the reader actually opens.

export const PUBLISHERS: Record<string, string> = {
  "wsj.com": "The Wall Street Journal",
  "barrons.com": "Barron's",
  "marketwatch.com": "MarketWatch",
  "ft.com": "Financial Times",
  "nytimes.com": "The New York Times",
  "washingtonpost.com": "The Washington Post",
  "bloomberg.com": "Bloomberg",
  "reuters.com": "Reuters",
  "apnews.com": "AP",
  "cnbc.com": "CNBC",
  "cnn.com": "CNN",
  "bbc.com": "BBC",
  "bbc.co.uk": "BBC",
  "theguardian.com": "The Guardian",
  "economist.com": "The Economist",
  "theinformation.com": "The Information",
  "semafor.com": "Semafor",
  "axios.com": "Axios",
  "politico.com": "Politico",
  "politico.eu": "Politico Europe",
  "eenews.net": "E&E News",
  "heatmap.news": "Heatmap",
  "latitudemedia.com": "Latitude Media",
  "canarymedia.com": "Canary Media",
  "utilitydive.com": "Utility Dive",
  "volts.wtf": "Volts",
  "datacenterdynamics.com": "Data Center Dynamics",
  "technologyreview.com": "MIT Technology Review",
  "theverge.com": "The Verge",
  "wired.com": "Wired",
  "techcrunch.com": "TechCrunch",
  "businessinsider.com": "Business Insider",
  "forbes.com": "Forbes",
  "fortune.com": "Fortune",
  "spglobal.com": "S&P Global",
  "elpais.com": "El País",
  "expansion.com": "Expansión",
  "cincodias.elpais.com": "Cinco Días",
  "elfinanciero.com.mx": "El Financiero",
  "elperiodicodelaenergia.com": "El Periódico de la Energía",
  "energiahoy.com": "Energía Hoy",
  "federalreserve.gov": "Federal Reserve",
  "ecb.europa.eu": "ECB",
  "banxico.org.mx": "Banxico",
  "iea.org": "IEA",
  "eia.gov": "EIA",
  "ferc.gov": "FERC",
  "energy.gov": "US Department of Energy",
};

export function hostOfUrl(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The known publisher whose domain matches the host or a parent of it (on.ft.com → ft.com). */
function lookup(host: string): { name: string; domain: string } | null {
  const parts = host.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join(".");
    if (PUBLISHERS[d]) return { name: PUBLISHERS[d], domain: d };
  }
  return null;
}

/**
 * Name and domain to credit. Known publishers by name; an unknown site linked from a
 * newsletter by its domain; feeds keep their own name (their links are their own site).
 */
export function publisherOf(url: string, fallbackName: string, sourceKind: "rss" | "email" = "email"): { name: string; domain: string | null } {
  const host = hostOfUrl(url);
  if (!host) return { name: fallbackName, domain: null };
  const known = lookup(host);
  if (known) return known;
  return sourceKind === "email" ? { name: host, domain: host } : { name: fallbackName, domain: host };
}

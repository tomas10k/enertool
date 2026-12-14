// Free daily sources for the home page indicators (FRED, ECB, ERCOT fallback). Each returns observations
// (date, value) from `start` (YYYY-MM-DD) onward.

import type { Observation } from "../../src/lib/indicators/changes.ts";

const UA = { "User-Agent": "EnertoolBot/1.0 (+https://enertool.app)" };

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return (await res.json()) as T;
}

/** FRED series (St. Louis Fed). Missing days are "." and skipped. */
export async function fred(seriesId: string, start: string, apiKey: string): Promise<Observation[]> {
  const qs = new URLSearchParams({ series_id: seriesId, api_key: apiKey, file_type: "json", observation_start: start });
  const json = await getJson<{ observations: { date: string; value: string }[] }>(`https://api.stlouisfed.org/fred/series/observations?${qs}`);
  return json.observations.filter((o) => o.value !== "." && o.value !== "").map((o) => ({ date: o.date, value: Number(o.value) }));
}

/** ECB euro reference rate: units of `currency` per 1 EUR. No key needed. */
export async function ecb(currency: string, start: string): Promise<Observation[]> {
  const res = await fetch(`https://data-api.ecb.europa.eu/service/data/EXR/D.${currency}.EUR.SP00.A?startPeriod=${start}&format=csvdata`, {
    headers: UA,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`ECB ${currency} ${res.status}`);
  const [header, ...lines] = (await res.text()).trim().split(/\r?\n/);
  const cols = header!.split(",");
  const iDate = cols.indexOf("TIME_PERIOD");
  const iVal = cols.indexOf("OBS_VALUE");
  return lines
    .map((l) => l.split(","))
    .filter((c) => c[iVal])
    .map((c) => ({ date: c[iDate]!, value: Number(c[iVal]) }));
}

/** USD/MXN from ECB cross rates: (MXN per EUR) / (USD per EUR), on dates both exist. */
export async function ecbUsdMxn(start: string): Promise<Observation[]> {
  const [mxn, usd] = await Promise.all([ecb("MXN", start), ecb("USD", start)]);
  const usdBy = new Map(usd.map((o) => [o.date, o.value]));
  return mxn.filter((o) => usdBy.has(o.date)).map((o) => ({ date: o.date, value: Math.round((o.value / usdBy.get(o.date)!) * 1e4) / 1e4 }));
}

/** ERCOT day ahead settlement point price at HB_NORTH, averaged over the day's hours. */
export async function ercotNorth(start: string, end: string, creds: { username: string; password: string; subscriptionKey: string }): Promise<Observation[]> {
  const CLIENT = "fec253ea-0d06-4272-a5e6-b478baeecd70";
  const token = await getJson<{ id_token?: string }>("https://ercotb2c.b2clogin.com/ercotb2c.onmicrosoft.com/B2C_1_PUBAPI-ROPC-FLOW/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username: creds.username, password: creds.password, grant_type: "password", scope: `openid ${CLIENT} offline_access`, client_id: CLIENT, response_type: "id_token" }),
  });
  if (!token.id_token) throw new Error("ERCOT login failed");
  const headers = { "Ocp-Apim-Subscription-Key": creds.subscriptionKey, Authorization: `Bearer ${token.id_token}` };

  const sums = new Map<string, { total: number; n: number }>();
  for (let page = 1, pages = 1; page <= pages; page++) {
    const qs = new URLSearchParams({ settlementPoint: "HB_NORTH", deliveryDateFrom: start, deliveryDateTo: end, size: "5000", page: String(page) });
    const json = await getJson<{ _meta: { totalPages: number }; fields: { name: string }[]; data: unknown[][] }>(
      `https://api.ercot.com/api/public-reports/np4-190-cd/dam_stlmnt_pnt_prices?${qs}`,
      { headers },
    );
    pages = json._meta.totalPages;
    const iDate = json.fields.findIndex((f) => f.name === "deliveryDate");
    const iPrice = json.fields.findIndex((f) => f.name === "settlementPointPrice");
    for (const row of json.data) {
      const date = String(row[iDate]).slice(0, 10);
      const s = sums.get(date) ?? { total: 0, n: 0 };
      s.total += Number(row[iPrice]);
      s.n++;
      sums.set(date, s);
    }
    if (page < pages) await new Promise((r) => setTimeout(r, 2500)); // ERCOT public API rate limit
  }
  return [...sums]
    .filter(([, s]) => s.n >= 20) // skip partial days
    .map(([date, s]) => ({ date, value: Math.round((s.total / s.n) * 100) / 100 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

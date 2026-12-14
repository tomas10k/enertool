import type { MetadataRoute } from "next";
import { publicEnv } from "@/config/env.public";
import { getApprovedCompanies, getDigests } from "@/lib/public/queries";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  const [digests, companies] = await Promise.all([getDigests(365), getApprovedCompanies()]);
  return [
    ...["", "/news", "/companies", "/deals", "/sources", "/study"].map((p) => ({ url: `${site}${p}` })),
    ...digests.map((d) => ({
      url: d.kind === "weekly" ? `${site}/news/${d.digest_date}?kind=weekly` : `${site}/news/${d.digest_date}`,
      lastModified: d.published_at,
    })),
    ...companies.map((c) => ({ url: `${site}/companies/${c.slug}` })),
  ];
}

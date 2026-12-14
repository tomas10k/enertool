import type { SupabaseClient } from "@supabase/supabase-js";
import { slugify } from "../../src/lib/admin/companySchema.ts";
import { MAX_PROPOSALS_PER_DAY, proposalsFromDeals } from "../../src/lib/companies/propose.ts";
import type { DealRow } from "../../src/lib/deals/fromNews.ts";
import { describeCompany } from "./describeCompany.ts";

// Stage 6 Propose: draft cards for untracked companies behind recent deals (growth
// rounds of $100M+, energy deal counterparties). Inserted as `proposed`, never approved.

export async function proposeCompanies(
  db: SupabaseClient,
  opts: { runId: string | null; sinceDays: number; dryRun?: boolean; cap?: number },
): Promise<{ proposed: string[]; failed: number }> {
  const since = new Date(Date.now() - opts.sinceDays * 86_400_000).toISOString().slice(0, 10);
  const { data: deals } = await db
    .from("deals")
    .select("kind, sector, company, amount_usd, round, investors, buyer, deal_type, mw, term_years, technology, announced_on, source_name, source_url, item_id")
    .not("item_id", "is", null)
    .eq("hidden", false)
    .gte("announced_on", since);
  const rows = ((deals ?? []) as unknown as DealRow[]).map((d) => ({ ...d, amount_usd: d.amount_usd === null ? null : Number(d.amount_usd), mw: d.mw === null ? null : Number(d.mw), fromNewsletter: false }));

  // Every company under any status: rejected ones are never proposed again.
  const { data: known } = await db.from("companies").select("name, slug");
  const proposals = proposalsFromDeals(rows, known ?? [], opts.cap ?? MAX_PROPOSALS_PER_DAY);
  if (opts.dryRun) {
    for (const p of proposals) console.log(`[propose] would propose ${p.name} (${p.sector}): ${p.reason}`);
    return { proposed: proposals.map((p) => p.name), failed: 0 };
  }

  const { data: settings } = await db.from("settings").select("hyphen_allowlist").limit(1).maybeSingle();
  const slugs = new Set((known ?? []).map((k: { slug: string }) => k.slug));
  const proposed: string[] = [];
  let failed = 0;
  for (const p of proposals) {
    try {
      const { data: item } = await db.from("items").select("title").eq("id", p.itemId).maybeSingle();
      const { card } = await describeCompany(db, {
        runId: opts.runId,
        stage: "propose",
        facts: { name: p.name, pitchbookName: null, hq: null, country: null, industry: p.sector === "tech" ? "technology" : "energy", valuationUsdM: null, newsContext: `${p.reason}. Story: ${item?.title ?? ""}` },
        allowedNames: settings?.hyphen_allowlist ?? [],
      });
      let slug = slugify(p.name);
      for (let i = 2; slugs.has(slug); i++) slug = `${slugify(p.name)}-${i}`;
      slugs.add(slug);
      const unsure = card.identity_confidence !== "high";
      const { error } = await db.from("companies").insert({
        slug,
        name: p.name,
        website: /^https?:\/\//.test(card.website) ? card.website : null,
        category: card.category,
        what_they_do: card.what_they_do,
        how_it_works: card.how_it_works,
        status: "proposed",
        source_item_id: p.itemId,
        description_status: "ai",
        identity_flag: unsure ? `${card.identity_confidence}: ${card.identity_note}`.slice(0, 400) : null,
        proposal_reason: p.reason,
      });
      if (error) throw new Error(error.message);
      proposed.push(p.name);
    } catch (err) {
      failed++;
      await db.from("dead_letters").insert({ run_id: opts.runId, stage: "propose", item_id: p.itemId, payload: { name: p.name, reason: p.reason }, error: String(err).slice(0, 2000) });
    }
  }
  return { proposed, failed };
}

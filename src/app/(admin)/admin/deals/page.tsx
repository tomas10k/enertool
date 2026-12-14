import Link from "next/link";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { formatDate, formatUsd } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setDealHidden } from "./actions";

async function DealAdminList() {
  await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const { data: deals, error } = await supabase
    .from("deals")
    .select("id, company, amount_usd, round, announced_on, hidden, kind, buyer, deal_type, mw, item_id")
    .order("announced_on", { ascending: false });
  if (error) return <p className="text-sm text-destructive">Could not load deals: {error.message}</p>;

  return (
    <>
      <Link href="/admin/deals/new" className="mono mb-4 inline-block border border-[var(--ink-primary)] px-3 py-1 text-[11px] uppercase hover:bg-[var(--bg-vellum-subtle)]">
        Add deal
      </Link>
      {!deals?.length ? (
        <EmptyState>No deals yet.</EmptyState>
      ) : (
        deals.map((d) => (
          <div key={d.id} className="ledger-row no-logo">
            <div>
              <Link href={`/admin/deals/${d.id}`} className="company-name hover:underline hover:underline-offset-4">
                {d.kind === "energy" && d.buyer ? `${d.buyer} → ${d.company}` : d.company}
              </Link>
              <span className="mono ml-2 text-[10px] text-[var(--ink-muted)] uppercase">
                {d.kind === "energy" ? "energy deal" : "round"}
                {d.item_id ? " · from the news" : " · by hand"}
                {d.hidden && " · hidden"}
              </span>
            </div>
            <div className="vertical-label mono ink-cleantech">{d.kind === "energy" ? (d.deal_type ?? "") : (d.round ?? "")}</div>
            <div className="metric-readout mono flex items-center justify-end gap-3">
              <span>
                {d.kind === "energy" && d.mw ? `${d.mw} MW` : formatUsd(d.amount_usd)}
                <span className="metric-sub">{formatDate(d.announced_on, "short")}</span>
              </span>
              <form action={setDealHidden}>
                <input type="hidden" name="id" value={d.id} />
                <input type="hidden" name="hidden" value={d.hidden ? "0" : "1"} />
                <button type="submit" className="mono text-[10px] uppercase underline-offset-4 hover:underline">
                  {d.hidden ? "Show" : "Hide"}
                </button>
              </form>
            </div>
          </div>
        ))
      )}
    </>
  );
}

export default function AdminDealsPage() {
  return (
    <PageShell title="Deals" meta="From the news and by hand">
      <DealAdminList />
    </PageShell>
  );
}

import Link from "next/link";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { byStage, costPerDigest, providerSpend, ptToday, type Budget, type SpendRow } from "@/lib/admin/spend";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { saveBudget } from "./actions";

export const metadata = { title: "Spend · Admin · Enertool" };

const usd = (n: number, digits = 2) => `$${n.toFixed(digits)}`;
const h2 = "digest-meta mono mt-10 first:mt-0";
const NAMES: Record<string, string> = { jev: "Jev (TypeSafe)", claude: "Claude (Anthropic)" };

async function Spend() {
  await verifyOwner();
  const db = await createSupabaseServerClient();
  const [spend, budgets] = await Promise.all([
    db.from("llm_spend_daily").select("day, provider, stage, calls, cost_usd").limit(5000),
    db.from("budgets").select("provider, credit_loaded_usd, alert_threshold_usd"),
  ]);
  if (spend.error) return <p className="text-sm text-destructive">Could not load spend: {spend.error.message}</p>;
  const rows = (spend.data ?? []).map((r) => ({ ...r, cost_usd: Number(r.cost_usd) })) as SpendRow[];
  const today = ptToday();
  const providers = providerSpend(rows, (budgets.data ?? []) as Budget[], today);
  const perDigest = costPerDigest(rows, today);
  const stages = byStage(rows, today);

  return (
    <>
      {providers.filter((p) => p.alert).map((p) => (
        <p key={p.provider} className="mb-4 border border-destructive px-3 py-2 text-sm text-destructive">
          {NAMES[p.provider]}: {usd(p.remaining)} left, under your {usd(p.threshold)} alert. Top up before the next runs fail.
        </p>
      ))}

      {providers.map((p) => (
        <section key={p.provider} className="source-row flex-col items-stretch">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="source-name">{NAMES[p.provider]}</div>
            <div className={cn("mono text-[13px]", p.alert ? "text-destructive" : p.loaded ? "ink-cleantech" : "text-[var(--ink-muted)]")}>
              {p.loaded ? `${usd(p.remaining)} remaining` : "enter credit loaded"}
            </div>
          </div>
          <p className="source-note mono text-[12px]">
            loaded {usd(p.loaded)} · spent to date {usd(p.spent, 4)} · next 30 days about {usd(p.projection30)}
          </p>
          <form action={saveBudget} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="provider" value={p.provider} />
            <label className="mono text-[10px] uppercase text-[var(--ink-muted)]">
              Credit loaded (total, USD)
              <input name="credit_loaded_usd" type="number" step="0.01" min="0" defaultValue={p.loaded} className="mt-1 block w-32 border border-[var(--border-hairline)] bg-transparent px-2 py-1 text-[13px] text-[var(--ink-primary)]" />
            </label>
            <label className="mono text-[10px] uppercase text-[var(--ink-muted)]">
              Alert under (USD)
              <input name="alert_threshold_usd" type="number" step="0.01" min="0" defaultValue={p.threshold} className="mt-1 block w-24 border border-[var(--border-hairline)] bg-transparent px-2 py-1 text-[13px] text-[var(--ink-primary)]" />
            </label>
            <Button type="submit" size="sm" variant="outline">Save</Button>
          </form>
        </section>
      ))}

      <h2 className={h2}>Cost per digest</h2>
      <p className="source-note">
        {perDigest === null ? "No digest in the last 7 days." : `${usd(perDigest, 3)} a weekday on average over the last 7 days (sorting, extraction, writing, spot check, deals and proposals).`}
      </p>

      <h2 className={h2}>Last 30 days by stage</h2>
      {!stages.length && <p className="sheet-empty">No calls recorded yet.</p>}
      <table className="mono w-full text-[12px]">
        <tbody>
          {stages.map((s) => (
            <tr key={`${s.provider}/${s.stage}`} className="border-t border-[var(--border-hairline)]">
              <td className="py-1 pr-2 uppercase text-[var(--ink-muted)]">{s.provider}</td>
              <td className="py-1 pr-2">{s.stage.replace(/_/g, " ")}</td>
              <td className="py-1 pr-2 text-right">{s.calls.toLocaleString("en-US")} calls</td>
              <td className="py-1 text-right">{usd(s.cost, 4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default function SpendPage() {
  return (
    <PageShell title="Spend" meta={<Link href="/admin">Admin</Link>}>
      <Spend />
    </PageShell>
  );
}

import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateIndicator } from "./actions";

const input = "w-full border border-[var(--border-hairline)] bg-transparent px-2 py-1 mono text-[13px]";

async function Indicators() {
  await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("indicators")
    .select("slug, label, code, value_prefix, unit, change_unit, value, change_value, as_of, visible, source, explainer, panel")
    .order("sort_order");
  if (error) return <p className="text-sm text-destructive">Could not load indicators: {error.message}</p>;

  return (
    <div>
      {(rows ?? []).map((r) => (
        <form key={r.slug} action={updateIndicator} className="grid grid-cols-2 items-end gap-3 border-b border-[var(--border-hairline)] py-4 sm:grid-cols-[1.4fr_1fr_0.8fr_1fr_auto_auto]">
          <input type="hidden" name="slug" value={r.slug} />
          <div className="col-span-2 sm:col-span-1">
            <div className="company-name text-[17px]">
              {r.label} <span className="mono text-[11px] text-[var(--ink-muted)]">{r.code}</span>
            </div>
            <div className="mono text-[10px] text-[var(--ink-muted)] uppercase">{r.source}</div>
          </div>
          <label className="mono text-[10px] uppercase text-[var(--ink-muted)]">
            Value {r.value_prefix}{r.unit && ` ${r.unit}`}
            <input name="value" defaultValue={r.value ?? ""} inputMode="decimal" className={input} />
          </label>
          <label className="mono text-[10px] uppercase text-[var(--ink-muted)]">
            Change {r.change_unit}
            <input name="change_value" defaultValue={r.change_value ?? ""} inputMode="decimal" className={input} />
          </label>
          <label className="mono text-[10px] uppercase text-[var(--ink-muted)]">
            As of
            <input name="as_of" type="date" defaultValue={r.as_of ?? ""} className={input} />
          </label>
          <label className="mono flex items-center gap-1 text-[10px] uppercase text-[var(--ink-muted)]">
            <input name="visible" type="checkbox" defaultChecked={r.visible} /> Show
          </label>
          <label className="col-span-2 mono text-[10px] uppercase text-[var(--ink-muted)] sm:col-span-6">
            What it means (back of the card{r.panel === "power" ? "; the power card uses its own line" : ""})
            <input name="explainer" defaultValue={r.explainer ?? ""} maxLength={280} className={`${input} normal-case font-sans`} />
          </label>
          <button type="submit" className="mono border border-[var(--ink-primary)] px-3 py-1 text-[11px] uppercase hover:bg-[var(--bg-vellum-subtle)]">
            Save
          </button>
        </form>
      ))}
    </div>
  );
}

export default function IndicatorsPage() {
  return (
    <PageShell
      title="Indicators"
      meta="Home page"
      intro="Filled automatically on weekdays at 6:30am and 1:45pm PT. Value edits hold until the next update; the explainer line is yours and is never overwritten."
      wide
    >
      <Indicators />
    </PageShell>
  );
}

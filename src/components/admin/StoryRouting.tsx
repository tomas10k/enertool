import { createSupabaseServerClient } from "@/lib/supabase/server";

// Admin, Digests: what the story log did with stories the reader already read on
// this day (dropped repeats, follow ups), with Jev's numbers, to tune the thresholds.

const ROUTE_LABEL: Record<string, string> = {
  repeat: "dropped",
  developing: "still developing",
  decision: "full item",
  read: "worth the read",
};

type Row = {
  role: string;
  used: boolean;
  outlet: string | null;
  piece_type: string | null;
  depth: number | null;
  p_match: number | null;
  p_new_fact: number | null;
  p_decision: number | null;
  stories: { title: string } | null;
  items: { title: string; canonical_url: string | null } | null;
};

export async function StoryRouting({ date }: { date: string }) {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("story_items")
    .select("role, used, outlet, piece_type, depth, p_match, p_new_fact, p_decision, stories(title), items(title, canonical_url)")
    .eq("digest_date", date)
    .neq("role", "new")
    .order("role")
    .limit(300);
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) return <p className="source-note">No repeats of earlier stories logged for this day.</p>;
  const n = (x: number | null) => (x === null ? "·" : Number(x).toFixed(2));
  return (
    <div className="overflow-x-auto">
      <table className="mono w-full text-left text-[11px]">
        <thead className="text-[var(--ink-muted)] uppercase">
          <tr>
            <th className="py-1 pr-3">Route</th>
            <th className="pr-3">Article</th>
            <th className="pr-3">Earlier story</th>
            <th className="pr-3">Match</th>
            <th className="pr-3">New</th>
            <th className="pr-3">Decision</th>
            <th>Kind</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-[var(--border-hairline)] align-top">
              <td className="py-1 pr-3 whitespace-nowrap">
                {ROUTE_LABEL[r.role] ?? r.role}
                {!r.used && r.role !== "repeat" && <span className="text-[var(--ink-muted)]"> (not shown)</span>}
              </td>
              <td className="pr-3">
                {r.items?.title ?? ""} <span className="text-[var(--ink-muted)]">{r.outlet}</span>
              </td>
              <td className="pr-3">{r.stories?.title ?? ""}</td>
              <td className="pr-3">{n(r.p_match)}</td>
              <td className="pr-3">{n(r.p_new_fact)}</td>
              <td className="pr-3">{n(r.p_decision)}</td>
              <td className="whitespace-nowrap">
                {r.piece_type ?? ""} {r.depth !== null ? Number(r.depth).toFixed(1) : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import { CompanyLogo } from "@/components/public/CompanyLogo";
import { LINKS } from "@/lib/study/learn/grid";
import { MODELS } from "@/lib/study/learn/gridModels";
import { BIG_PLAYERS, PLAYERS_AS_OF, type Hold } from "@/lib/study/learn/gridPlayers";
import { cn } from "@/lib/utils";

const HOLD_LABEL: Record<Exclude<Hold, "">, string> = { r: "Regulated", m: "Market business", d: "Recent or pending deal" };
const MAX_CAP = Math.max(...BIG_PLAYERS.map((p) => p.capB));

/** Slides 21 and 22: the biggest listed players, and which links they own in each region. */
export function OwnersGrid() {
  return (
    <div className="og">
      <div className="og-legend">
        {(["r", "m", "d"] as const).map((h) => (
          <span key={h}>
            <i className={cn("og-tile", `hold-${h}`)}>G</i> {HOLD_LABEL[h]}
          </span>
        ))}
      </div>
      {BIG_PLAYERS.map((p) => (
        <article key={p.name} className="og-row">
          <header className="og-who">
            <CompanyLogo company={{ website: `https://${p.website}`, logo_path: null }} name={p.name} size={36} />
            <span className="og-name">
              <b>{p.name}</b>
              <span className={cn("og-kind", p.ytd < 0 && "is-producer")}>{p.kind}</span>
            </span>
            <span className="og-cap">
              <span className="og-bar" style={{ width: `${(p.capB / MAX_CAP) * 100}%` }} />
              <span className="mono">
                ${p.capB}B <span className={p.ytd < 0 ? "is-down" : "is-up"}>{p.ytd > 0 ? "+" : ""}{p.ytd}%</span>
              </span>
            </span>
          </header>
          <div className="og-regions">
            {MODELS.map((m) => {
              const h = p.regions[m.key];
              return (
                <div key={m.key} className={cn("og-cell", `model-${m.key}`, !h && "is-empty")}>
                  <span className="og-region mono">{m.name}</span>
                  {typeof h === "string" ? (
                    <span className="og-note">{h}</span>
                  ) : h ? (
                    <>
                      <span className="og-tiles">
                        {LINKS.map((l, i) => (
                          <i key={l.key} className={cn("og-tile", h.links[i] ? `hold-${h.links[i]}` : "hold-none")} title={`${l.name}: ${h.links[i] ? HOLD_LABEL[h.links[i] as Exclude<Hold, "">] : "not owned"}`}>
                            {l.key}
                          </i>
                        ))}
                      </span>
                      <span className="og-where">{h.where}</span>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </article>
      ))}
      <p className="og-foot mono">Market cap and total return this year as of {PLAYERS_AS_OF}. Regulated utilities rose; both power producers fell.</p>
    </div>
  );
}

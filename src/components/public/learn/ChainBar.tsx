import { LINKS, OWNER_LABEL, type Chain, type Owner } from "@/lib/study/learn/grid";
import { cn } from "@/lib/utils";

const BADGE = { new: "New", changed: "Changed", ended: "Ended" } as const;

/** The five links of the power chain, colored by who owns them, with the regulator underneath. */
export function ChainBar({ chain, showReg = true }: { chain: Chain; showReg?: boolean }) {
  return (
    <div className="cb" aria-label="Who owns and regulates each link">
      {LINKS.map((l, i) => {
        const c = chain[i]!;
        return (
          <div key={l.key} className="cb-col">
            <span className="cb-head">
              <b>{l.key}</b> {l.name}
            </span>
            <span className={cn("cb-tile", `own-${c.owner}`)} title={OWNER_LABEL[c.owner]}>
              {c.badge && <em className={cn("cb-badge", `is-${c.badge}`)}>{BADGE[c.badge]}</em>}
              {c.label}
            </span>
            {showReg && (
              <span className={cn("cb-reg", /FERC|FPC/.test(c.reg) && "is-fed")}>
                {c.reg}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function OwnerLegend({ owners = ["utility", "independent", "rto"] }: { owners?: Owner[] }) {
  return (
    <div className="cb-legend">
      {owners.map((o) => (
        <span key={o}>
          <i className={cn("cb-dot", `own-${o}`)} /> {OWNER_LABEL[o]}
        </span>
      ))}
      <span>
        <i className="cb-dot is-fed" /> Federal regulator
      </span>
    </div>
  );
}

import { useId } from "react";
import type { Diagram } from "@/lib/study/learn/storageTechs";

export type Mode = "charge" | "discharge";

/** A small schematic of how a storage technology charges and discharges. Arrows flip with the mode. */
export function TechDiagram({ kind, ion, mode }: { kind: Diagram; ion?: string; mode: Mode }) {
  const id = useId().replace(/:/g, "");
  const charging = mode === "charge";
  const arrow = `url(#a${id})`;
  // A flow arrow from (x1,y1) to (x2,y2), reversed when discharging.
  const flow = (x1: number, y1: number, x2: number, y2: number, key?: string) => {
    const [a, b] = charging ? [[x1, y1], [x2, y2]] : [[x2, y2], [x1, y1]];
    return <line key={key} className="td-flow" x1={a![0]} y1={a![1]} x2={b![0]} y2={b![1]} markerEnd={arrow} />;
  };

  return (
    <svg className={`td td-${mode}`} viewBox="0 0 160 100" role="img" aria-label={`${kind} diagram, ${charging ? "charging" : "discharging"}`}>
      <defs>
        <marker id={`a${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="td-head" />
        </marker>
      </defs>
      {kind === "cell" && (
        <>
          <rect className="td-box" x="20" y="22" width="120" height="62" rx="8" />
          <rect className="td-elec" x="26" y="28" width="24" height="50" rx="3" />
          <rect className="td-elec is-alt" x="110" y="28" width="24" height="50" rx="3" />
          <line className="td-sep" x1="80" y1="26" x2="80" y2="80" />
          {[40, 54, 68].map((y, i) => (
            <g key={y}>
              <circle className="td-ion" cx={charging ? 60 + i * 4 : 96 - i * 4} cy={y} r="6" />
              <text className="td-ion-t" x={charging ? 60 + i * 4 : 96 - i * 4} y={y + 2.5}>{ion?.replace("+", "")}</text>
            </g>
          ))}
          {flow(104, 90, 56, 90)}
          <text className="td-label" x="38" y="18">anode</text>
          <text className="td-label" x="122" y="18">cathode</text>
        </>
      )}
      {kind === "plating" && (
        <>
          <rect className="td-box" x="20" y="22" width="120" height="62" rx="8" />
          <rect className="td-liquid" x="24" y="26" width="112" height="54" rx="5" />
          <rect className="td-elec" x="28" y="30" width="8" height="46" rx="2" />
          <rect className="td-metal" x="36" y="30" width={charging ? 12 : 3} height="46" rx="2" />
          <text className="td-ion-t is-dark" x="90" y="56">{ion} in water</text>
          {flow(80, 90, 50, 90)}
          <text className="td-label" x="42" y="18">zinc layer</text>
        </>
      )}
      {kind === "flow" && (
        <>
          <rect className="td-tank" x="6" y="30" width="34" height="54" rx="6" />
          <rect className="td-tank is-alt" x="120" y="30" width="34" height="54" rx="6" />
          <rect className="td-stack" x="62" y="34" width="36" height="46" rx="4" />
          <line className="td-sep" x1="80" y1="36" x2="80" y2="78" />
          {flow(40, 46, 62, 46, "l1")}
          {flow(62, 70, 40, 70, "l2")}
          {flow(120, 46, 98, 46, "r1")}
          {flow(98, 70, 120, 70, "r2")}
          <text className="td-label" x="23" y="24">tank</text>
          <text className="td-label" x="80" y="24">stack</text>
          <text className="td-label" x="137" y="24">tank</text>
          <text className="td-ion-t is-dark" x="23" y="62">{ion}</text>
          <text className="td-ion-t is-dark" x="137" y="62">{ion}</text>
        </>
      )}
      {kind === "hydro" && (
        <>
          <path className="td-ground" d="M0,40 L50,40 L120,88 L160,88 L160,100 L0,100 z" />
          <rect className="td-water" x="6" y={charging ? 24 : 32} width="40" height={charging ? 16 : 8} rx="2" />
          <rect className="td-water" x="118" y={charging ? 82 : 72} width="38" height={charging ? 6 : 16} rx="2" />
          {flow(110, 74, 54, 36)}
          <circle className="td-turbine" cx="84" cy="56" r="7" />
          <text className="td-label" x="26" y="16">upper</text>
          <text className="td-label" x="137" y="64">lower</text>
        </>
      )}
      {kind === "air" && (
        <>
          <rect className="td-ground" x="0" y="44" width="160" height="56" />
          <ellipse className="td-cavern" cx="70" cy="80" rx="44" ry="13" />
          <rect className="td-box" x="54" y="14" width="32" height="22" rx="4" />
          <rect className="td-heat" x="112" y="14" width="36" height="22" rx="4" />
          {flow(70, 38, 70, 68, "a")}
          {flow(88, 25, 110, 25, "h")}
          <text className="td-label" x="70" y="10">{charging ? "compressor" : "turbine"}</text>
          <text className="td-label" x="130" y="10">saved heat</text>
          <text className="td-label is-light" x="70" y="83">air</text>
        </>
      )}
      {kind === "heat" && (
        <>
          <rect className="td-box" x="44" y="22" width="56" height="62" rx="6" />
          {[0, 1, 2].map((r) => (
            <rect key={r} className={charging ? "td-brick is-hot" : "td-brick"} x="50" y={28 + r * 18} width="44" height="14" rx="2" />
          ))}
          {charging ? flow(8, 53, 42, 53) : flow(102, 53, 140, 53)}
          <text className="td-label" x="20" y="44">{charging ? "power" : ""}</text>
          <text className="td-label" x="128" y="44">{charging ? "" : "steam"}</text>
          <path className="td-factory" d="M130,84 L130,64 L140,70 L140,64 L150,70 L150,84 z" />
          <text className="td-label" x="72" y="16">over 1,000°C</text>
        </>
      )}
      {kind === "ironair" && (
        <>
          <rect className="td-box" x="20" y="22" width="120" height="62" rx="8" />
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <circle key={n} className={charging ? "td-iron" : "td-iron is-rust"} cx={42 + (n % 3) * 16} cy={n < 3 ? 44 : 62} r="7" />
          ))}
          {flow(100, 53, 134, 53)}
          <text className="td-label" x="58" y="18">{charging ? "iron" : "rust"}</text>
          <text className="td-label" x="118" y="44">{charging ? "oxygen out" : "air in"}</text>
        </>
      )}
    </svg>
  );
}

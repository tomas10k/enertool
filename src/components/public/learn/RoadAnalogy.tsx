import { ROAD } from "@/lib/study/learn/grid";

const UTIL = "#1B2F3D";
const IND = "#E8643A";
const RTO = "#3E7C8C";

/** A tiny road: who owns it, whose cars drive, who sits at the gate. */
function Road({ gate }: { gate: (typeof ROAD)[number]["gate"] }) {
  const car = (x: number, color: string, y = 22) => <rect x={x} y={y} width="22" height="12" rx="3" fill={color} />;
  return (
    <svg viewBox="0 0 220 76" className="rd-svg" aria-hidden>
      <rect x="0" y="14" width="220" height="42" rx="4" fill="#D9D6CD" />
      <line x1="0" y1="35" x2="220" y2="35" stroke="#FAF9F5" strokeWidth="2" strokeDasharray="10 8" />
      {gate === "utility" && (
        <>
          {car(150, UTIL)}
          {car(118, UTIL)}
          {car(30, IND, 40)}
          <text x="6" y="10" fontSize="9" fill="#5E6159">waits</text>
        </>
      )}
      {gate === "toll" && (
        <>
          <rect x="100" y="6" width="14" height="58" rx="2" fill="#C9A66B" />
          {car(140, UTIL)}
          {car(60, IND, 40)}
          {car(20, UTIL, 40)}
          <text x="98" y="74" fontSize="9" fill="#5E6159">toll</text>
        </>
      )}
      {gate === "rto" && (
        <>
          <circle cx="110" cy="35" r="12" fill={RTO} />
          <text x="110" y="39" fontSize="10" textAnchor="middle" fill="#FFF">RTO</text>
          {car(150, UTIL)}
          {car(50, IND, 40)}
          {car(170, IND, 40)}
        </>
      )}
    </svg>
  );
}

export function RoadAnalogy() {
  return (
    <div className="rd">
      {ROAD.map((r) => (
        <figure key={r.year} className="rd-card">
          <Road gate={r.gate} />
          <figcaption>
            <span className="rd-year mono">{r.year} · {r.law}</span>
            <span className="rd-line">{r.line}</span>
          </figcaption>
        </figure>
      ))}
      <p className="rd-key">
        <i style={{ background: UTIL }} /> Utility cars <i style={{ background: IND }} /> Independent cars
      </p>
    </div>
  );
}

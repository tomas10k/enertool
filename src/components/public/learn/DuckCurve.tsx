import { DUCK } from "@/lib/study/learn/storage";

const W = 560;
const H = 220;
const MIN = -6;
const MAX = 24;
const x = (h: number) => 34 + (h / 23) * (W - 44);
const y = (gw: number) => 12 + ((MAX - gw) / (MAX - MIN)) * (H - 40);
const path = (vals: number[]) => vals.map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

/** CAISO's lowest net load day, 2018 against 2025: solar empties the middle of the day. */
export function DuckCurve() {
  return (
    <figure className="dc">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="CAISO net load by hour: in 2025 midday net load falls below zero, then ramps up about 23 GW by 8pm">
        {[0, 10, 20].map((g) => (
          <g key={g}>
            <line x1={34} x2={W - 10} y1={y(g)} y2={y(g)} className={g === 0 ? "dc-zero" : "dc-grid"} />
            <text x={28} y={y(g) + 4} textAnchor="end" className="dc-tick">{g} GW</text>
          </g>
        ))}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={x(h)} y={H - 8} textAnchor="middle" className="dc-tick">
            {h === 0 ? "midnight" : h === 12 ? "noon" : `${h}h`}
          </text>
        ))}
        <rect x={x(9)} y={y(MAX)} width={x(16) - x(9)} height={y(MIN) - y(MAX)} className="dc-sun" />
        <rect x={x(17)} y={y(MAX)} width={x(21) - x(17)} height={y(MIN) - y(MAX)} className="dc-peak" />
        <path d={path(DUCK.y2018)} className="dc-old" />
        <path d={path(DUCK.y2025)} className="dc-new" />
        <text x={x(12.5)} y={y(MAX) + 12} textAnchor="middle" className="dc-label">charge on cheap solar</text>
        <text x={x(19)} y={y(MAX) + 12} textAnchor="middle" className="dc-label">discharge at peak</text>
        <text x={x(13)} y={y(-4.2) + 16} textAnchor="middle" className="dc-year is-new">2025</text>
        <text x={x(13)} y={y(7.5) - 6} textAnchor="middle" className="dc-year">2018</text>
      </svg>
      <figcaption>Net load = demand minus wind and solar. The belly is the midday solar glut; the neck is the evening ramp that 4 hour batteries now cover.</figcaption>
    </figure>
  );
}

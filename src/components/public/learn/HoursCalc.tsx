"use client";

import { useState } from "react";

/** MW is how fast, MWh is how much. Drag both and watch the hours. */
export function HoursCalc() {
  const [mw, setMw] = useState(100);
  const [mwh, setMwh] = useState(400);
  const hours = mwh / mw;
  const fill = Math.min(1, mwh / 1000);
  // The pipe gets wider with MW: 4 px at 10 MW, 36 px at 500 MW.
  const bore = Math.round(4 + ((mw - 10) / 490) * 32);

  return (
    <div className="hc">
      <div className="hc-visual" aria-hidden>
        <div className="hc-tank">
          <span className="hc-water" style={{ height: `${fill * 100}%` }} />
          <span className="hc-pipe" style={{ height: bore }} />
        </div>
        <span className="hc-cap mono">tank = MWh</span>
        <span className="hc-cap is-pipe mono">pipe width = MW</span>
      </div>
      <div className="hc-controls">
        <label>
          <span>Power (how wide the pipe is): <b className="mono">{mw} MW</b></span>
          <input type="range" min={10} max={500} step={10} value={mw} onChange={(e) => setMw(Number(e.target.value))} />
        </label>
        <label>
          <span>Energy (how big the tank is): <b className="mono">{mwh} MWh</b></span>
          <input type="range" min={10} max={1000} step={10} value={mwh} onChange={(e) => setMwh(Number(e.target.value))} />
        </label>
        <p className="hc-out">
          {mwh} MWh ÷ {mw} MW = <b>{hours >= 10 ? Math.round(hours) : hours.toFixed(1)} hours</b> at full power
        </p>
      </div>
    </div>
  );
}

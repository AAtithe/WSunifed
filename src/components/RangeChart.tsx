"use client";
import { useState } from "react";

// One measure against the peer set: the full range as a thin rule, the middle half as a
// band, the median as a tick, and this group as the coral marker (coral marks where you
// are). The better end is labelled, because for labour and prime cost lower is better.

export interface Range { label: string; min: number; p25: number; median: number; p75: number; max: number; own: number; better: "higher" | "lower"; unit: "pct" | "pence"; band: string }

const fmt = (v: number, unit: "pct" | "pence") => (unit === "pct" ? `${v.toFixed(1)}%` : "£" + Math.round(v / 100).toLocaleString("en-GB"));

export function RangeChart({ r }: { r: Range }) {
  const [hover, setHover] = useState(false);
  const W = 560, H = 58, L = 8, R = 8;
  const lo = Math.min(r.min, r.own), hi = Math.max(r.max, r.own), pad = (hi - lo) * 0.06 || 1;
  const x = (v: number) => L + ((W - L - R) * (v - (lo - pad))) / (hi - lo + 2 * pad);
  const mid = 26;
  return (
    <div className="chartbox" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${r.label}: you ${fmt(r.own, r.unit)}, peer median ${fmt(r.median, r.unit)}, middle half ${fmt(r.p25, r.unit)} to ${fmt(r.p75, r.unit)}`}>
        <line x1={x(r.min)} x2={x(r.max)} y1={mid} y2={mid} stroke="var(--wsblue)" strokeWidth={2} strokeLinecap="round" />
        <rect x={x(r.p25)} y={mid - 9} width={Math.max(2, x(r.p75) - x(r.p25))} height={18} rx={4} fill="var(--tint)" stroke="var(--wsblue)" />
        <line x1={x(r.median)} x2={x(r.median)} y1={mid - 11} y2={mid + 11} stroke="var(--navy)" strokeWidth={2.5} />
        <circle cx={x(r.own)} cy={mid} r={hover ? 8 : 7} fill="var(--coral)" stroke="#fff" strokeWidth={2.5} />
        <g className="axis">
          <text x={L} y={H - 4}>{r.better === "lower" ? "Better" : "Worse"}</text>
          <text x={W - R} y={H - 4} textAnchor="end">{r.better === "lower" ? "Worse" : "Better"}</text>
          <text x={x(r.median)} y={mid - 15} textAnchor="middle">median {fmt(r.median, r.unit)}</text>
        </g>
      </svg>
      {hover && (
        <div className="tip" style={{ left: `${(x(r.own) / W) * 100}%`, top: "10%" }}>
          <div className="h">{r.label}</div>
          <div className="row"><span>You</span><b>{fmt(r.own, r.unit)}</b></div>
          <div className="row"><span>Peer median</span><b>{fmt(r.median, r.unit)}</b></div>
          <div className="row"><span>Middle half</span><b>{fmt(r.p25, r.unit)} to {fmt(r.p75, r.unit)}</b></div>
          <div className="row"><span>Range</span><b>{fmt(r.min, r.unit)} to {fmt(r.max, r.unit)}</b></div>
        </div>
      )}
    </div>
  );
}

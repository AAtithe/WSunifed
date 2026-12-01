"use client";
import { useState } from "react";

// Menu engineering scatter: popularity across, margin per dish up. The two dashed lines are
// the menu's own averages; each corner is labelled, and the legend repeats the colours.

export interface Point { id: string; name: string; units: number; marginEach: number; gpPct: number; quadrant: "star" | "ploughhorse" | "puzzle" | "dog" }

const Q = {
  star: { label: "Stars", hint: "popular and profitable", cls: "var(--ch2)" },
  ploughhorse: { label: "Ploughhorses", hint: "popular, thin margin", cls: "var(--ch0)" },
  puzzle: { label: "Puzzles", hint: "profitable, few orders", cls: "var(--ch3)" },
  dog: { label: "Dogs", hint: "neither", cls: "var(--ch1)" },
} as const;

const gbp = (p: number) => "£" + (p / 100).toFixed(2);

export function MenuChart({ points, unitsLine, marginLine }: { points: Point[]; unitsLine: number; marginLine: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const W = 640, H = 340, L = 56, R = 14, T = 14, B = 34;
  const maxU = Math.max(unitsLine * 2, ...points.map((p) => p.units)) * 1.06;
  const maxM = Math.max(marginLine * 2, ...points.map((p) => p.marginEach)) * 1.08;
  const x = (u: number) => L + ((W - L - R) * u) / maxU;
  const y = (m: number) => T + (H - T - B) * (1 - Math.max(0, m) / maxM);
  const h = points.find((p) => p.id === hover);
  const ticksM = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((maxM * f) / 100) * 100);
  return (
    <div className="chartbox">
      <div className="legend">
        {(Object.keys(Q) as (keyof typeof Q)[]).map((k) => <span key={k}><i style={{ background: Q[k].cls, height: 8, width: 8, borderRadius: 4 }} />{Q[k].label}, {Q[k].hint}</span>)}
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Dishes by popularity and margin">
        <g className="grid">{ticksM.map((t) => <line key={t} x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticksM.map((t) => <text key={t} x={L - 8} y={y(t) + 4} textAnchor="end">{gbp(t)}</text>)}
          <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle">Sold over four weeks</text>
          <text x={x(unitsLine)} y={H - 20} textAnchor="middle">{Math.round(unitsLine)}</text>
        </g>
        <line x1={x(unitsLine)} x2={x(unitsLine)} y1={T} y2={H - B} stroke="var(--mid)" strokeDasharray="4 4" />
        <line x1={L} x2={W - R} y1={y(marginLine)} y2={y(marginLine)} stroke="var(--mid)" strokeDasharray="4 4" />
        <g style={{ fontSize: 11, fontWeight: 700, fill: "var(--muted)", fontFamily: "var(--font)" }}>
          <text x={W - R - 6} y={T + 14} textAnchor="end">Stars</text>
          <text x={L + 6} y={T + 14}>Puzzles</text>
          <text x={W - R - 6} y={H - B - 8} textAnchor="end">Ploughhorses</text>
          <text x={L + 6} y={H - B - 8}>Dogs</text>
        </g>
        {points.map((p) => (
          <g key={p.id} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(p.id)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${p.name}: ${p.units} sold, ${gbp(p.marginEach)} margin each, ${Q[p.quadrant].label}`}>
            <circle cx={x(p.units)} cy={y(p.marginEach)} r={14} fill="transparent" />
            <circle cx={x(p.units)} cy={y(p.marginEach)} r={hover === p.id ? 7.5 : 6} fill={Q[p.quadrant].cls} stroke="#fff" strokeWidth={2} opacity={hover && hover !== p.id ? 0.45 : 1} />
          </g>
        ))}
      </svg>
      {h && (
        <div className="tip" style={{ left: `${(x(h.units) / W) * 100}%`, top: `${(y(h.marginEach) / H) * 100}%` }}>
          <div className="h">{h.name}</div>
          <div className="row"><span>Sold</span><b>{h.units.toLocaleString("en-GB")}</b></div>
          <div className="row"><span>Margin each</span><b>{gbp(h.marginEach)}</b></div>
          <div className="row"><span>Gross profit</span><b>{h.gpPct.toFixed(1)}%</b></div>
          <div className="row"><span>Group</span><b>{Q[h.quadrant].label}</b></div>
        </div>
      )}
    </div>
  );
}

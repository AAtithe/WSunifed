"use client";
import { useRef, useState } from "react";

// Months against budget: actual months solid, forecast months dashed from the last actual,
// budget as the house's dashed blue. One axis, a tooltip per month, a legend.
// Values are pence; labels like "Apr 26".

const gbpK = (p: number) => (Math.abs(p) >= 100_000_000 ? `£${(p / 100_000_000).toFixed(2)}m` : `£${Math.round(p / 100_000)}k`);
const gbp = (p: number) => (p < 0 ? "(" : "") + "£" + Math.round(Math.abs(p) / 100).toLocaleString("en-GB") + (p < 0 ? ")" : "");

function nice(v: number) {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, v))));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag;
  return v;
}

export function MonthChart({ labels, actual, budget, actualCount, label, height = 240, fromZero = true }: {
  labels: string[]; actual: number[]; budget: number[]; actualCount: number; label: string; height?: number; fromZero?: boolean;
}) {
  const W = 760, H = height, L = 56, R = 16, T = 14, B = 26;
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const all = [...actual, ...budget];
  const lo = Math.min(0, ...all), hi = Math.max(...all);
  const min = fromZero ? (lo < 0 ? -nice(-lo) : 0) : Math.floor(Math.min(...all) * 0.85);
  const max = min + nice((hi - min) * 1.06 || 1);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, labels.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min));
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const path = (vals: number[], from: number, to: number) => vals.slice(from, to + 1).map((v, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = actualCount - 1;

  return (
    <div className="chartbox">
      <div className="legend">
        <span><i className="c0" />{label}, actual</span>
        <span><i className="fc" />{label}, forecast</span>
        <span><i className="dash" />Budget</span>
      </div>
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} by month: actual, forecast and budget`}
        onMouseMove={(e) => { const b = ref.current?.getBoundingClientRect(); if (!b) return; const px = ((e.clientX - b.left) / b.width) * W; setHover(Math.max(0, Math.min(labels.length - 1, Math.round(((px - L) / (W - L - R)) * (labels.length - 1))))); }}
        onMouseLeave={() => setHover(null)}>
        <g className="grid">{ticks.map((t) => <line key={t} x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={L - 8} y={y(t) + 4} textAnchor="end">{gbpK(t)}</text>)}
          {labels.map((l, i) => <text key={l} x={x(i)} y={H - 6} textAnchor="middle">{l}</text>)}
        </g>
        {last >= 0 && last < labels.length - 1 && <rect x={x(last)} y={T} width={x(labels.length - 1) - x(last)} height={H - T - B} fill="var(--tint)" opacity=".55" />}
        <path className="ln ghost" d={path(budget, 0, budget.length - 1)} />
        {last >= 0 && <path className="ln s0" d={path(actual, 0, last)} style={{ ["--len" as string]: 1600 }} />}
        {last < labels.length - 1 && <path d={path(actual, Math.max(0, last), labels.length - 1)} fill="none" stroke="var(--ch0)" strokeWidth={2.2} strokeDasharray="7 5" strokeLinecap="round" />}
        {actual.map((v, i) => <circle key={i} className="dotm s0" cx={x(i)} cy={y(v)} r={i <= last ? 3.5 : 2.5} style={i > last ? { fill: "#fff", stroke: "var(--ch0)", strokeWidth: 2 } : undefined} />)}
        {hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
        <rect className="hit" x={L} y={T} width={W - L - R} height={H - T - B} />
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(Math.min(y(actual[hover]), y(budget[hover])) / H) * 100}%` }}>
          <div className="h">{labels[hover]}{hover > last ? ", forecast" : ""}</div>
          <div className="row"><span><i style={{ background: "var(--ch0)" }} />{hover > last ? "Forecast" : "Actual"}</span><b>{gbp(actual[hover])}</b></div>
          <div className="row"><span><i style={{ background: "var(--wsblue)" }} />Budget</span><b>{gbp(budget[hover])}</b></div>
          <div className="row"><span>Difference</span><b>{gbp(actual[hover] - budget[hover])}</b></div>
        </div>
      )}
    </div>
  );
}

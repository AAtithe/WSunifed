"use client";
import { useMemo, useRef, useState } from "react";

// Inline SVG charts in the house manner (Signal's build/parts/charts.js is the model):
// one axis, thin marks, quiet grid, Signal's four validated series colours, a legend
// for two or more series, and a crosshair tooltip on hover.

const gbp = (p: number) => "£" + Math.round(p / 100).toLocaleString("en-GB");
const gbpK = (p: number) => (p >= 100_000_000 ? `£${(p / 100_000_000).toFixed(2)}m` : `£${Math.round(p / 100_000)}k`);
const compact = (p: number) => { const v = p / 100; return v >= 1_000_000 ? `£${(v / 1_000_000).toFixed(2)}m` : v >= 10_000 ? `£${(v / 1000).toFixed(1)}k` : `£${Math.round(v).toLocaleString("en-GB")}`; };
// Named formats: a server page passes the name, never a function.
const FORMATS = { gbp, compact, tenthsPct: (n: number) => (n / 10).toFixed(1) + "%" };
export type FormatName = keyof typeof FORMATS;

function niceMax(v: number) {
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag;
  return v;
}

export interface Series { key: string; label: string; values: number[]; cls: "s0" | "s1" | "s2" | "s3" | "ghost" }

export function LineChart({ labels, series, height = 240, fmt = "gbp", area = true, tipPrefix = "Week ending " }: {
  labels: string[]; series: Series[]; height?: number; fmt?: FormatName; area?: boolean; tipPrefix?: string;
}) {
  const format = FORMATS[fmt];
  const W = 760, H = height, L = 52, R = 16, T = 12, B = 26;
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values);
  const lo = Math.min(...all), hi = Math.max(...all);
  // A weekly sales line is read for its movement, so the axis starts near the data,
  // on a round number, and says so in its labels.
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, hi)))) / 10;
  const min = Math.max(0, Math.floor((lo * 0.85) / mag) * mag);
  const max = min + niceMax((hi * 1.04 - min) || 1);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, labels.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min));
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const paths = useMemo(() => series.map((s) => s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")), [series]); // eslint-disable-line

  function onMove(e: React.MouseEvent) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (labels.length - 1));
    setHover(Math.max(0, Math.min(labels.length - 1, i)));
  }

  return (
    <div className="chartbox">
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => <span key={s.key}><i className={s.cls === "ghost" ? "dash" : "c" + s.cls.slice(1)} />{s.label}</span>)}
        </div>
      )}
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.label).join(", ") + " by week"} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <g className="grid">{ticks.map((t) => <line key={t} x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={L - 8} y={y(t) + 4} textAnchor="end">{gbpK(t)}</text>)}
          {labels.map((l, i) => (i % 2 === (labels.length - 1) % 2 ? <text key={l} x={x(i)} y={H - 6} textAnchor="middle">{l}</text> : null))}
        </g>
        {area && series[0] && series[0].cls !== "ghost" && (
          <path className={"area " + series[0].cls} d={`${paths[0]}L${x(labels.length - 1)},${y(min)}L${x(0)},${y(min)}Z`} />
        )}
        {series.map((s, k) => <path key={s.key} className={"ln " + s.cls} d={paths[k]} style={{ ["--len" as string]: 1600 }} />)}
        {series[0] && (
          <text className="lbl" x={x(labels.length - 1) - 4} y={y(series[0].values.at(-1)!) - 10} textAnchor="end">{format(series[0].values.at(-1)!)}</text>
        )}
        {hover !== null && (
          <g>
            <line className="cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />
            {series.map((s) => <circle key={s.key} className={"dotm " + (s.cls === "ghost" ? "s0" : s.cls)} cx={x(hover)} cy={y(s.values[hover])} r={4.5} style={s.cls === "ghost" ? { fill: "var(--wsblue)" } : undefined} />)}
          </g>
        )}
        <rect className="hit" x={L} y={T} width={W - L - R} height={H - T - B} />
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(Math.min(...series.map((s) => y(s.values[hover]))) / H) * 100}%` }}>
          <div className="h">{tipPrefix}{labels[hover]}</div>
          {series.map((s) => (
            <div className="row" key={s.key}>
              <span><i style={{ background: s.cls === "ghost" ? "var(--wsblue)" : `var(--ch${s.cls.slice(1)})` }} />{s.label}</span>
              <b>{format(s.values[hover])}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BarChart({ items, height = 200, fmt = "gbp", target }: {
  items: { label: string; value: number; cls?: "s0" | "s1" | "s2" | "s3" }[]; height?: number; fmt?: FormatName; target?: number;
}) {
  const format = FORMATS[fmt];
  const W = 520, H = height, L = 8, R = 8, T = 22, B = 26;
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...items.map((i) => i.value), target ?? 0) * 1.05);
  const bw = (W - L - R) / items.length;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <div className="chartbox">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={items.map((i) => `${i.label} ${format(i.value)}`).join(", ")}>
        <g className="grid"><line x1={L} x2={W - R} y1={H - B} y2={H - B} /></g>
        {target !== undefined && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--coral)" strokeDasharray="4 4" strokeWidth={1.5} />}
        {items.map((it, i) => {
          const h = H - B - y(it.value);
          const bx = L + i * bw + bw * 0.22, w = bw * 0.56;
          return (
            <g key={it.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <path className={"bar " + (it.cls ?? "s0")} style={{ animationDelay: `${i * 60}ms`, opacity: hover === null || hover === i ? 1 : 0.55 }}
                d={`M${bx},${H - B}V${H - B - h + 4}q0,-4 4,-4h${w - 8}q4,0 4,4V${H - B}Z`} />
              <text className="lbl" x={bx + w / 2} y={y(it.value) - 6} textAnchor="middle">{format(it.value)}</text>
              <g className="axis"><text x={bx + w / 2} y={H - 8} textAnchor="middle">{it.label}</text></g>
              <rect className="hit" x={L + i * bw} y={T} width={bw} height={H - T - B} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Spark({ values, cls = "s0" }: { values: number[]; cls?: string }) {
  const W = 120, H = 34;
  const lo = Math.min(...values), hi = Math.max(...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(1)},${(H - 3 - ((v - lo) / (hi - lo || 1)) * (H - 6)).toFixed(1)}`);
  return (
    <svg className="chart spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline className={"ln " + cls} points={pts.join(" ")} style={{ strokeWidth: 1.8, ["--len" as string]: 300 }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Ring({ value, size = 92, label }: { value: number; size?: number; label: string }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle className="bg" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={7} />
      <circle className="fg" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={7} strokeDasharray={c} strokeDashoffset={c * (1 - value)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dy="6" textAnchor="middle" style={{ fontSize: 17, fontWeight: 700, fill: "var(--navy)", fontFamily: "var(--font)" }}>{Math.round(value * 100)}%</text>
    </svg>
  );
}

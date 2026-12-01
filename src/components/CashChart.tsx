"use client";
import { useRef, useState } from "react";

// The 13-week cash line: closing balance each week, the floor as a dashed coral line, the
// low point marked, and each week's money in and out on hover. One axis, as the house's
// charts are; each week's net movement is a thin bar rising from the bottom of the chart,
// its height measured on the same scale, so nothing needs a second axis.

export interface CashPoint { label: string; opening: number; totalIn: number; totalOut: number; closing: number }

const gbp = (p: number) => (p < 0 ? "−" : "") + "£" + Math.abs(Math.round(p / 100)).toLocaleString("en-GB");
const gbpK = (p: number) => (Math.abs(p) >= 100_000_000 ? `£${(p / 100_000_000).toFixed(2)}m` : `£${Math.round(p / 100_000)}k`);

function nice(v: number) {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, v))));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag;
  return v;
}

export function CashChart({ points, floor, lowIndex }: { points: CashPoint[]; floor: number; lowIndex: number }) {
  const W = 760, H = 280, L = 58, R = 18, T = 16, B = 28;
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const vals = [...points.map((p) => p.closing), points[0]?.opening ?? 0, floor];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const step = nice((hi - Math.min(0, lo)) / 4);
  const min = lo < 0 ? -Math.ceil(-lo / step) * step : Math.max(0, Math.floor((lo * 0.8) / step) * step);
  const max = min + step * Math.ceil((hi * 1.05 - min) / step);
  const n = points.length;
  const x = (i: number) => L + ((i + 0.5) * (W - L - R)) / n;
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min || 1));
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.closing).toFixed(1)}`).join("");
  const bw = ((W - L - R) / n) * 0.34;

  function onMove(e: React.MouseEvent) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.floor(((px - L) / (W - L - R)) * n))));
  }

  return (
    <div className="chartbox">
      <div className="legend">
        <span><i className="c0" />Cash at the end of each week</span>
        <span><i className="floor" />Your floor</span>
        <span><i className="net" />Net movement in the week</span>
      </div>
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cash over ${n} weeks. Lowest ${gbp(points[lowIndex]?.closing ?? 0)} in week ${lowIndex + 1}.`} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <g className="grid">{ticks.map((t) => <line key={t} x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={L - 8} y={y(t) + 4} textAnchor="end">{gbpK(t)}</text>)}
          {points.map((p, i) => (i % 2 === 0 ? <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text> : null))}
        </g>
        {points.map((p, i) => {
          const net = p.totalIn - p.totalOut, base = y(min), top = y(min + Math.abs(net));
          return <rect key={"n" + i} className={"cash-net" + (net < 0 ? " neg" : "")} x={x(i) - bw / 2} y={Math.min(base, top)} width={bw} height={Math.abs(base - top)} rx={2} />;
        })}
        <path className="area s0" d={`${path}L${x(n - 1)},${y(min)}L${x(0)},${y(min)}Z`} />
        <line className="cash-floor" x1={L} x2={W - R} y1={y(floor)} y2={y(floor)} />
        <text className="cash-floor-l" x={W - R} y={y(floor) - 6} textAnchor="end">Floor {gbpK(floor)}</text>
        <path className="ln s0" d={path} style={{ ["--len" as string]: 1600 }} />
        {points[lowIndex] && (
          <g>
            <circle className="cash-low" cx={x(lowIndex)} cy={y(points[lowIndex].closing)} r={6} />
            <text className="lbl" x={x(lowIndex)} y={y(points[lowIndex].closing) + 22} textAnchor="middle">Low {gbpK(points[lowIndex].closing)}</text>
          </g>
        )}
        {hover !== null && (
          <g>
            <line className="cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />
            <circle className="dotm s0" cx={x(hover)} cy={y(points[hover].closing)} r={4.5} />
          </g>
        )}
        <rect className="hit" x={L} y={T} width={W - L - R} height={H - T - B} />
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(points[hover].closing) / H) * 100}%` }}>
          <div className="h">Week {hover + 1}, from {points[hover].label}</div>
          <div className="row"><span>Starts at</span><b>{gbp(points[hover].opening)}</b></div>
          <div className="row"><span>Money in</span><b>{gbp(points[hover].totalIn)}</b></div>
          <div className="row"><span>Money out</span><b>{gbp(-points[hover].totalOut)}</b></div>
          <div className="row"><span>Ends at</span><b>{gbp(points[hover].closing)}</b></div>
        </div>
      )}
    </div>
  );
}

import type { Portal, Source } from "../portal/types";
import { seed } from "./pulse-data";

// Peer benchmarks: the group against anonymised groups of the same kind and size. A peer is
// never named and no single peer's figure is shown: only the range, quartiles and median,
// and only when at least MIN_PEERS groups are in the set, so no one can be worked out.

export const MIN_PEERS = 8;

export type MeasureKey = "labour" | "gp" | "prime" | "sph" | "salesPerSite" | "ebitda";
export interface Measure { key: MeasureKey; label: string; better: "higher" | "lower"; unit: "pct" | "pence"; explain: string }

export const MEASURES: Measure[] = [
  { key: "labour", label: "Labour", better: "lower", unit: "pct", explain: "Wages, NI and pension as a share of sales" },
  { key: "gp", label: "Gross profit", better: "higher", unit: "pct", explain: "Sales less food and drink cost, as a share of sales" },
  { key: "prime", label: "Prime cost", better: "lower", unit: "pct", explain: "Food, drink and labour together, as a share of sales" },
  { key: "sph", label: "Spend a head", better: "higher", unit: "pence", explain: "Average a guest spends, VAT included" },
  { key: "salesPerSite", label: "Sales a site a week", better: "higher", unit: "pence", explain: "Last week's sales divided by sites trading" },
  { key: "ebitda", label: "EBITDA", better: "higher", unit: "pct", explain: "Earnings before interest, tax, depreciation and amortisation, as a share of sales" },
];

export type Figures = Record<MeasureKey, number>;

// Where each kind of group sits, roughly, across the firm's client base. The demonstration
// peer set is drawn around these; live, the set is the consenting clients' own figures.
const CENTRE: Record<string, Figures> = {
  restaurants: { labour: 30.6, gp: 70.2, prime: 60.4, sph: 2_880, salesPerSite: 4_300_000, ebitda: 11.2 },
  pubs: { labour: 28.4, gp: 66.9, prime: 61.5, sph: 2_460, salesPerSite: 2_950_000, ebitda: 13.4 },
};
const SPREAD: Figures = { labour: 3.2, gp: 3.0, prime: 3.4, sph: 520, salesPerSite: 900_000, ebitda: 3.6 };

export const kindOf = (kind: string) => (/pub/i.test(kind) ? "pubs" : "restaurants");

export function peersFor(kind: string, count?: number): Figures[] {
  const k = kindOf(kind);
  const n = count ?? (k === "pubs" ? 11 : 14);
  return Array.from({ length: n }, (_, i) => {
    const f = {} as Figures;
    for (const m of MEASURES) {
      const r = seed(`${k}:${i}:${m.key}`) + seed(`${i}:${m.key}:${k}`) - 1; // -1 to 1, weighted to the middle
      const v = CENTRE[k][m.key] + r * SPREAD[m.key];
      f[m.key] = m.unit === "pence" ? Math.round(v) : Math.round(v * 10) / 10;
    }
    return f;
  });
}

// The group's own figures from last week's flash.
export function ownFigures(p: Portal): Figures | null {
  const s = p.performance.sites;
  const sales = s.reduce((a, x) => a + x.sales, 0), covers = s.reduce((a, x) => a + x.covers, 0);
  if (!s.length || !sales) return null;
  const w = (k: "gpPct" | "labourPct" | "primeCostPct") => s.reduce((a, x) => a + x[k] * x.sales, 0) / sales;
  const turnover = p.performance.pl.find((l) => l.line === "Turnover")?.actual ?? 0;
  const ebitda = p.performance.pl.find((l) => l.line === "EBITDA")?.actual ?? 0;
  return {
    labour: w("labourPct"), gp: w("gpPct"), prime: w("primeCostPct"), sph: Math.round(sales / Math.max(1, covers)),
    salesPerSite: Math.round(sales / s.length), ebitda: turnover ? (ebitda / turnover) * 100 : NaN,
  };
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface Comparison {
  measure: Measure; min: number; p25: number; median: number; p75: number; max: number; own: number;
  // Share of peers this group does better than, 0 to 100, in the measure's own direction.
  better: number; band: "top quarter" | "better than the median" | "worse than the median" | "bottom quarter";
}

export interface Benchmarks { source: Source; kind: string; peers: number; withheld: boolean; rows: Comparison[] }

export function compare(kind: string, own: Figures, peers: Figures[], source: Source): Benchmarks {
  const withheld = peers.length < MIN_PEERS;
  const rows = withheld ? [] : MEASURES.filter((m) => Number.isFinite(own[m.key])).map((measure) => {
    const v = peers.map((p) => p[measure.key]).sort((a, b) => a - b);
    const o = own[measure.key];
    const beat = v.filter((x) => (measure.better === "higher" ? o > x : o < x)).length;
    const better = Math.round((beat / v.length) * 100);
    const band = better >= 75 ? "top quarter" : better >= 50 ? "better than the median" : better > 25 ? "worse than the median" : "bottom quarter";
    return { measure, min: v[0], p25: quantile(v, 0.25), median: quantile(v, 0.5), p75: quantile(v, 0.75), max: v[v.length - 1], own: o, better, band } as Comparison;
  });
  return { source, kind: kindOf(kind), peers: peers.length, withheld, rows };
}

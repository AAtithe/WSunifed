// Alerts: the thresholds a group sets, checked against its figures. Pure, like the cash
// engine, so the alert centre, the bell, the Monday briefing and the tests agree.

import type { Portal, ProductKey } from "../portal/types";
import type { CashForecast } from "./cash-engine";

export interface Thresholds {
  labourMaxPct: number;
  gpMinPct: number;
  salesVsBudgetMinPct: number; // e.g. -5 means warn when a site is more than 5% behind budget
  cashFloor: number; // pence
  priceRiseMaxPct: number;
  deadlineDays: number;
  bankDetailChanges: boolean;
  bankFeeds: boolean;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  labourMaxPct: 30, gpMinPct: 68, salesVsBudgetMinPct: -5, cashFloor: 15_000_000, priceRiseMaxPct: 5, deadlineDays: 7, bankDetailChanges: true, bankFeeds: true,
};

export interface Feed { name: string; bank: string; state: "ok" | "expiring" | "expired"; expires: string | null }

export interface Alert {
  id: string; // stable while the thing it is about is the same
  fingerprint: string; // changes when the figure behind it moves enough to tell again
  severity: "serious" | "warning";
  title: string;
  detail: string;
  href: string;
  product: ProductKey;
}

const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to.slice(0, 10) + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / DAY);
const pounds = (p: number) => "£" + Math.round(p / 100).toLocaleString("en-GB");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const when = (iso: string) => { const d = new Date(iso.slice(0, 10) + "T12:00:00Z"); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

export function evaluate(p: Portal, t: Thresholds, ctx: { today: string; cash?: CashForecast | null; feeds?: Feed[] }): Alert[] {
  const out: Alert[] = [];
  const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;

  for (const s of p.performance.sites) {
    if (s.labourPct > t.labourMaxPct) {
      const over = s.labourPct - t.labourMaxPct;
      out.push({ id: `labour:${s.siteId}`, fingerprint: s.labourPct.toFixed(1), severity: over >= 2 ? "serious" : "warning", product: "insights", href: `/performance?site=${s.siteId}`,
        title: `${name(s.siteId)} labour at ${s.labourPct.toFixed(1)}%`, detail: `${over.toFixed(1)} points above your ${t.labourMaxPct}% limit last week.` });
    }
    if (s.gpPct < t.gpMinPct) {
      out.push({ id: `gp:${s.siteId}`, fingerprint: s.gpPct.toFixed(1), severity: t.gpMinPct - s.gpPct >= 2 ? "serious" : "warning", product: "insights", href: `/performance?site=${s.siteId}`,
        title: `${name(s.siteId)} gross profit at ${s.gpPct.toFixed(1)}%`, detail: `Below your ${t.gpMinPct}% floor last week.` });
    }
    const vs = s.budget ? ((s.sales - s.budget) / s.budget) * 100 : 0;
    if (s.budget && vs < t.salesVsBudgetMinPct) {
      out.push({ id: `sales:${s.siteId}`, fingerprint: vs.toFixed(0), severity: vs < t.salesVsBudgetMinPct * 2 ? "serious" : "warning", product: "insights", href: `/performance?site=${s.siteId}`,
        title: `${name(s.siteId)} sales ${Math.abs(vs).toFixed(1)}% behind budget`, detail: `${pounds(s.sales)} against ${pounds(s.budget)} last week.` });
    }
  }

  const c = ctx.cash;
  if (c && t.cashFloor > 0) {
    if (c.low.closing < t.cashFloor) {
      out.push({ id: "cash:low", fingerprint: `${c.low.n}:${Math.round(c.low.closing / 1_000_000)}`, severity: "serious", product: "signal", href: "/cash",
        title: `Cash falls below your ${pounds(t.cashFloor)} floor`, detail: `Lowest in the week of ${when(c.low.start)}, at ${pounds(c.low.closing)}. ${c.low.causes.map((x) => x.label).slice(0, 2).join(" and ")} fall due that week.` });
    } else if (c.low.closing < t.cashFloor * 1.25) {
      out.push({ id: "cash:low", fingerprint: `${c.low.n}:near`, severity: "warning", product: "signal", href: "/cash",
        title: "Cash comes close to your floor", detail: `Lowest in the week of ${when(c.low.start)}, at ${pounds(c.low.closing)}, within a quarter of the ${pounds(t.cashFloor)} floor.` });
    }
  }

  for (const b of p.bills.items.filter((x) => x.status === "pending" || x.status === "on_hold")) {
    for (const f of b.flags) {
      const rise = f.match(/[Pp]rice up (\d+(?:\.\d+)?)%/);
      if (rise && Number(rise[1]) > t.priceRiseMaxPct)
        out.push({ id: `price:${b.supplier}`, fingerprint: rise[1], severity: "warning", product: "autoap", href: "/bills#" + b.id,
          title: `${b.supplier} prices up ${rise[1]}%`, detail: `On bill ${b.number}, above your ${t.priceRiseMaxPct}% limit. ${f}.` });
      if (t.bankDetailChanges && /bank details/i.test(f))
        out.push({ id: `bank:${b.id}`, fingerprint: f, severity: "serious", product: "autoap", href: "/bills#" + b.id,
          title: `${b.supplier} bank details changed`, detail: `${f}. Check before bill ${b.number} for ${pounds(b.total)} is paid.` });
    }
  }

  if (t.bankFeeds)
    for (const f of ctx.feeds ?? []) {
      if (f.state === "ok") continue;
      out.push({ id: `feed:${f.name}`, fingerprint: f.state, severity: f.state === "expired" ? "serious" : "warning", product: "signal", href: "/books",
        title: f.state === "expired" ? `${f.name} bank feed has stopped` : `${f.name} bank feed needs renewing`,
        detail: f.state === "expired" ? `${f.bank} consent ended${f.expires ? " on " + when(f.expires) : ""}. Until it is renewed the books cannot close on time.` : `${f.bank} consent ends on ${when(f.expires ?? ctx.today)}. Renewing takes two minutes in your banking app.` });
    }

  for (const d of p.tax.deadlines) {
    if (d.state === "paid" || d.state === "filed") continue;
    const n = days(ctx.today, d.due);
    if (n < 0 || n > t.deadlineDays) continue;
    out.push({ id: `deadline:${d.id}`, fingerprint: d.state, severity: d.state === "ready_to_sign" && n <= 3 ? "serious" : "warning", product: "signal", href: "/tax",
      title: `${d.label} due in ${n} day${n === 1 ? "" : "s"}`, detail: d.state === "ready_to_sign" ? "Ready for your signature." : `${d.owner} is preparing it.` });
  }

  const rank = { serious: 0, warning: 1 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

// Reads the settings form, keeping each threshold within sensible bounds.
export function parseThresholds(form: { get(k: string): unknown }): Thresholds {
  const n = (k: string, lo: number, hi: number, d: number) => { const v = Number(String(form.get(k) ?? "").trim()); return Number.isFinite(v) && String(form.get(k) ?? "").trim() !== "" ? Math.max(lo, Math.min(hi, v)) : d; };
  const floorPounds = String(form.get("cashFloor") ?? "").replace(/[£,\s]/g, "");
  const m = floorPounds.match(/^(\d{1,9})$/);
  return {
    labourMaxPct: n("labourMaxPct", 10, 60, DEFAULT_THRESHOLDS.labourMaxPct),
    gpMinPct: n("gpMinPct", 30, 90, DEFAULT_THRESHOLDS.gpMinPct),
    salesVsBudgetMinPct: n("salesVsBudgetMinPct", -50, 0, DEFAULT_THRESHOLDS.salesVsBudgetMinPct),
    cashFloor: m ? Number(m[1]) * 100 : DEFAULT_THRESHOLDS.cashFloor,
    priceRiseMaxPct: n("priceRiseMaxPct", 0, 50, DEFAULT_THRESHOLDS.priceRiseMaxPct),
    deadlineDays: Math.round(n("deadlineDays", 1, 30, DEFAULT_THRESHOLDS.deadlineDays)),
    bankDetailChanges: form.get("bankDetailChanges") === "on",
    bankFeeds: form.get("bankFeeds") === "on",
  };
}

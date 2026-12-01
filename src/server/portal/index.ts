import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { ConnectorError } from "../connectors/http";
import { liveBills } from "../connectors/autoap";
import { livePerformance } from "../connectors/insights";
import { livePayroll } from "../connectors/teampay";
import { liveBooks, liveTax } from "../connectors/signal";
import { orgSpec, type OrgSpec } from "../orgs";
import { store, type Actor } from "../store";
import { buildDemo } from "./demo";
import { isLive } from "./products";
import type { Action, Bill, Portal, ProductKey, Source } from "./types";
import { date } from "@/lib/format";

// The client data boundary. Every screen reads through getPortal, which builds each area
// from its product (live when connected, demonstration figures otherwise), folds in the
// decisions people made, and trims to what this person may see: a site-scoped manager
// gets their sites only, and a capability the role lacks comes back empty.

export interface Decision { state: string; by: string; at: string }

export async function recordDecision(orgId: string, key: string, state: string, actor: Actor, note?: string) {
  await store().append({ orgId, kind: "decision", key, data: { state, note }, actor });
}

export async function decisionsFor(orgId: string): Promise<Map<string, Decision>> {
  const latest = new Map<string, Decision>();
  for (const e of await store().events<{ state: string }>({ orgId, kinds: ["decision"], limit: 2000 }))
    if (!latest.has(e.key)) latest.set(e.key, { state: e.data.state, by: e.actor?.name ?? "", at: e.at });
  return latest;
}

// An area from its product: the live read when connected, else the demonstration figures.
// A live read that fails keeps the area's shape, empties its figures and says why.
async function area<T extends { source: Source }>(product: ProductKey, demo: T, live: () => Promise<Omit<T, "source">>, empty: Omit<T, "source">): Promise<T> {
  if (!isLive(product)) return demo;
  const asAt = new Date().toISOString();
  try {
    return { ...(await live()), source: { product, live: true, asAt } } as T;
  } catch (e) {
    const why = e instanceof ConnectorError ? e.message : "Could not be read.";
    return { ...empty, source: { product, live: true, asAt, error: why } } as T;
  }
}

export async function loadPortal(spec: OrgSpec): Promise<Portal> {
  const d = buildDemo(spec);
  const r = spec.refs;
  const [performance, payroll, bills, books, tax] = await Promise.all([
    area("insights", d.performance, () => livePerformance(r, d.performance), { ...d.performance, trend: [], bySite: {}, sites: [], pl: [], commentary: [] }),
    area("teampay", d.payroll, () => livePayroll(r, []), { runs: [], tronc: [], headcount: [], leaveRequests: [] }),
    area("autoap", d.bills, () => liveBills(r), { items: [], nextPaymentRun: { date: "", bills: 0, total: 0 }, capturedThisWeek: 0, autoApproved: 0, medianHoursToApprove: 0, topSuppliers: [] }),
    area("signal", d.books, () => liveBooks(r, d.books), { ...d.books, cash: [], cashTrend: [], debtors: [], queries: [], close: { ...d.books.close, steps: [] } }),
    area("signal", d.tax, () => liveTax(r, d.tax), { ...d.tax, deadlines: [] }),
  ]);
  return { ...d, performance, payroll, bills, books, tax };
}

export const getPortal = cache(async (user: CurrentUser): Promise<Portal> => {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group " + user.orgId);
  const base = await loadPortal(spec);
  const decided = await decisionsFor(user.orgId);
  const allowed = user.sites ? new Set(user.sites) : null;
  const inScope = (siteId: string) => !allowed || allowed.has(siteId);

  for (const b of base.bills.items) {
    const d = decided.get("bill:" + b.id);
    if (d) { b.status = d.state as Bill["status"]; b.level = `${d.state === "approved" ? "Approved" : d.state === "rejected" ? "Declined" : "Held"} by ${d.by}`; }
  }
  for (const r of base.payroll.runs) { const d = decided.get("payrun:" + r.id); if (d) r.status = d.state as typeof r.status; }
  for (const t of base.payroll.tronc) { const d = decided.get("tronc:" + t.id); if (d) t.status = d.state as typeof t.status; }
  if (decided.get("vat:" + base.tax.vat.id)) {
    base.tax.vat.state = "filed";
    const dl = base.tax.deadlines.find((x) => x.id === "d1"); if (dl) dl.state = "filed";
    const doc = base.documents.find((x) => x.id === "doc2"); if (doc) doc.needsSignature = false;
  }
  base.books.queries = base.books.queries.filter((q) => !decided.get("query:" + q.id));

  // The close follows what was decided.
  const step = (start: string) => base.books.close.steps.find((s) => s.label.startsWith(start));
  const pr = base.payroll.runs.find((r) => r.id === "pr-w35"), ps = step("Week 35");
  if (pr && ps && pr.status === "approved") { ps.state = "done"; ps.note = "Approved, posting to Signal"; }
  const tr = base.payroll.tronc.find((t) => t.id === "tr-nov"), ts = step("Tronc");
  if (tr && ts && tr.status === "approved") ts.state = "done";
  const bs = step("Supplier bills"), pending = base.bills.items.filter((b) => b.status === "pending").length;
  if (bs) bs.note = pending ? `${pending} waiting for approval` : "All approved";

  if (allowed) {
    base.org.sites = base.org.sites.filter((s) => inScope(s.id));
    base.performance.sites = base.performance.sites.filter((s) => inScope(s.siteId));
    base.performance.bySite = Object.fromEntries(Object.entries(base.performance.bySite).filter(([k]) => inScope(k)));
    const ids = Object.keys(base.performance.bySite);
    base.performance.trend = base.performance.trend.map((w, i) => ({
      weekEnding: w.weekEnding,
      sales: ids.reduce((a, k) => a + base.performance.bySite[k][i].sales, 0),
      budget: ids.reduce((a, k) => a + base.performance.bySite[k][i].budget, 0),
      lastYear: ids.reduce((a, k) => a + base.performance.bySite[k][i].lastYear, 0),
    }));
    base.performance.pl = []; // the group P&L is not a site manager's
    base.performance.commentary = [];
    base.bills.items = base.bills.items.filter((b) => inScope(b.siteId));
    base.bills.topSuppliers = [];
    base.payroll.headcount = base.payroll.headcount.filter((h) => inScope(h.siteId));
    const names = new Set(base.org.sites.map((s) => s.name));
    base.payroll.leaveRequests = base.payroll.leaveRequests.filter((l) => names.has(l.site));
  }
  if (!user.caps.has("bills")) base.bills.items = [];
  if (!user.caps.has("books")) { base.books.cash = []; base.books.cashTrend = []; base.books.debtors = []; base.books.queries = []; }
  if (!user.caps.has("tax")) base.tax.deadlines = [];
  if (!user.caps.has("payroll")) { base.payroll.runs = []; base.payroll.tronc = []; }
  return base;
});

// What needs this person, across every product, most urgent first. Features add their own
// through src/server/features/registry.ts.
export function actionsFor(user: CurrentUser, p: Portal): Action[] {
  const out: Action[] = [];
  if (user.caps.has("payroll.approve")) {
    for (const r of p.payroll.runs.filter((r) => r.status === "pending"))
      out.push({ id: "payrun:" + r.id, product: "teampay", title: `Approve ${r.label} payroll`, detail: `${r.employees} people, paid ${date(r.payDate)}`, amount: r.net, due: r.approveBy, href: "/payroll", urgency: "now" });
    for (const t of p.payroll.tronc.filter((t) => t.status === "draft"))
      out.push({ id: "tronc:" + t.id, product: "teampay", title: `Approve ${t.period} tronc`, detail: `${t.members} people share the pot`, amount: t.pot, due: "2026-12-03", href: "/payroll#tronc", urgency: "soon" });
  }
  if (user.caps.has("bills.approve")) {
    const pending = p.bills.items.filter((b) => b.status === "pending");
    if (pending.length)
      out.push({ id: "bills", product: "autoap", title: `Approve ${pending.length} supplier bill${pending.length === 1 ? "" : "s"}`, detail: `${pending.filter((b) => b.flags.length).length} flagged for a closer look`, amount: pending.reduce((a, b) => a + b.total, 0), due: "2026-12-02", href: "/bills", urgency: "now" });
  }
  if (user.caps.has("tax.sign") && p.tax.vat.state === "ready_to_sign")
    out.push({ id: "vat", product: "signal", title: "Sign the VAT return", detail: p.tax.vat.period, amount: p.tax.vat.boxes[4].value, due: p.tax.vat.due, href: "/tax", urgency: "soon" });
  if (user.caps.has("books.lock") && p.books.queries.length)
    out.push({ id: "queries", product: "signal", title: `Answer ${p.books.queries.length} question${p.books.queries.length === 1 ? "" : "s"} from your accountant`, detail: "So the November close is not held up", amount: null, due: "2026-12-01", href: "/books#queries", urgency: "soon" });
  const waiting = p.threads.filter((t) => t.status === "waiting_on_you");
  if (user.caps.has("requests") && waiting.length)
    out.push({ id: "threads", product: "wsop", title: `Reply to ${waiting[0].messages[0].from}`, detail: waiting[0].subject, amount: null, due: null, href: "/requests", urgency: "later" });
  return out;
}

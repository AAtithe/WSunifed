import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { demoPortal } from "./demo";
import type { Action, Bill, Portal } from "./types";
import { date } from "@/lib/format";

// The client data boundary. Every screen reads through getPortal, which trims to
// what this person may see: a site-scoped manager gets their sites only, and a
// capability the role lacks comes back empty rather than hidden by the page.

// Decisions made in this instance (approvals, signatures). With a live product the
// decision is sent to that product instead and this map is not used.
const decisions = new Map<string, { state: string; by: string; at: string }>();

export function recordDecision(key: string, state: string, by: string) {
  decisions.set(key, { state, by, at: new Date().toISOString() });
}

export const getPortal = cache(async (user: CurrentUser): Promise<Portal> => {
  const base: Portal = structuredClone(demoPortal);
  const allowed = user.sites ? new Set(user.sites) : null;
  const inScope = (siteId: string) => !allowed || allowed.has(siteId);

  for (const b of base.bills.items) {
    const d = decisions.get("bill:" + b.id);
    if (d) { b.status = d.state as Bill["status"]; b.level = `${d.state === "approved" ? "Approved" : d.state === "rejected" ? "Declined" : "Held"} by ${d.by}`; }
  }
  for (const r of base.payroll.runs) {
    const d = decisions.get("payrun:" + r.id);
    if (d) r.status = d.state as typeof r.status;
  }
  for (const t of base.payroll.tronc) {
    const d = decisions.get("tronc:" + t.id);
    if (d) t.status = d.state as typeof t.status;
  }
  const v = decisions.get("vat:" + base.tax.vat.id);
  if (v) {
    base.tax.vat.state = "filed";
    const dl = base.tax.deadlines.find((x) => x.id === "d1");
    if (dl) dl.state = "filed";
    const doc = base.documents.find((x) => x.id === "doc2");
    if (doc) doc.needsSignature = false;
  }
  for (const q of base.books.queries) if (decisions.get("query:" + q.id)) q.id = "answered:" + q.id;
  base.books.queries = base.books.queries.filter((q) => !q.id.startsWith("answered:"));

  // Payroll step of the close follows the pay run.
  const pr = base.payroll.runs.find((r) => r.id === "pr-w35");
  const step = base.books.close.steps.find((s) => s.label.startsWith("Week 35"));
  if (pr && step && pr.status === "approved") { step.state = "done"; step.note = "Approved, posting to Signal"; }
  const tr = base.payroll.tronc.find((t) => t.id === "tr-nov");
  const tstep = base.books.close.steps.find((s) => s.label.startsWith("Tronc"));
  if (tr && tstep && tr.status === "approved") tstep.state = "done";
  const pendingBills = base.bills.items.filter((b) => b.status === "pending").length;
  const bstep = base.books.close.steps.find((s) => s.label.startsWith("Supplier bills"));
  if (bstep) bstep.note = pendingBills ? `${pendingBills} waiting for approval` : "All approved";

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
    base.bills.items = base.bills.items.filter((b) => inScope(b.siteId));
    base.payroll.headcount = base.payroll.headcount.filter((h) => inScope(h.siteId));
    const names = new Set(base.org.sites.map((s) => s.name));
    base.payroll.leaveRequests = base.payroll.leaveRequests.filter((l) => names.has(l.site));
  }
  if (!user.caps.has("bills")) base.bills.items = [];
  if (!user.caps.has("books")) { base.books.cash = []; base.books.debtors = []; base.books.queries = []; }
  if (!user.caps.has("tax")) base.tax.deadlines = [];
  return base;
});

// What needs this person, across every product, most urgent first.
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

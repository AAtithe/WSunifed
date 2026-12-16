import "server-only";
import { createHash } from "node:crypto";
import { liveStatutory, liveYearEndRequests, type SignalStatutory } from "../connectors/statutory";
import { ConnectorError } from "../connectors/http";
import { peopleIn } from "../directory";
import type { OrgSpec } from "../orgs";
import { isLive } from "../portal/products";
import type { Source } from "../portal/types";
import { store, type StoredFile } from "../store";
import { TODAY } from "@/lib/format";

// The year just ended: the statutory accounts and the CT600 as Signal builds them
// (lib/statutory.js), the director's signatures, and the documents the accountant asked for.
// Every money figure is integer pence.

export interface Line { key: string; line: string; now: number; prior: number; total?: boolean }
export interface Check { key: string; title: string; state: "pass" | "warn" | "fail"; reviewedBy: string }
export interface Signature { by: string; at: string; figures: string; lapsed: boolean }
export interface RequestItem { key: string; title: string; detail: string; state: "requested" | "received" | "accepted"; files: StoredFile[] }

export interface YearEnd {
  id: string;
  source: Source;
  entity: string;
  yearEnd: string;
  yearStart: string;
  chDue: string;
  pl: Line[];
  bs: Line[];
  checks: Check[];
  ct600: { profits: number; addBack: number; allowances: number; chargeable: number; tax: number; payBy: string; fileBy: string };
  figures: string; // SHA-256 over every figure, the way Signal signs
  signed: { accounts: Signature | null; ct600: Signature | null };
  requests: RequestItem[];
}

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// The most recent year end on or before today, from "31 March".
export function lastYearEnd(yearEnd: string, today = TODAY): string {
  const [d, mName] = yearEnd.toLowerCase().split(/\s+/);
  const m = MONTHS.indexOf(mName);
  const ty = Number(today.slice(0, 4));
  for (const y of [ty, ty - 1]) {
    const e = iso(y, m, Number(d));
    if (e <= today) return e;
  }
  return iso(ty - 1, m, Number(d));
}

// Months after a date, landing on the month end when the date is one (Companies House's rule).
function addMonths(date: string, n: number, plusDays = 0) {
  const [y, m] = date.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  end.setUTCDate(end.getUTCDate() + plusDays);
  return end.toISOString().slice(0, 10);
}

export function fingerprint(x: { yearEnd: string; pl: Line[]; bs: Line[]; ct600: YearEnd["ct600"] }): string {
  const canon = [x.yearEnd, ...x.pl.map((l) => `${l.key}=${l.now}`), ...x.bs.map((l) => `${l.key}=${l.now}`), `ct.chargeable=${x.ct600.chargeable}`, `ct.tax=${x.ct600.tax}`].join("|");
  return createHash("sha256").update(canon).digest("hex");
}

const REQUESTS = [
  { key: "bank", title: "Bank statements at the year end", detail: "Every account, showing the closing balance on the year-end date" },
  { key: "stock", title: "Stock counts at the year end", detail: "Signed count sheets for every site, food and drink separately" },
  { key: "assets", title: "Invoices for fixed asset additions", detail: "Equipment, refits and fit-out costs over £1,000" },
  { key: "loans", title: "Loan statements", detail: "The lender's statement at the year end, with interest charged" },
  { key: "leases", title: "Lease agreements", detail: "Any new or renewed lease in the year, with rent reviews" },
  { key: "dla", title: "Director loan account notes", detail: "Anything paid personally for the business, or taken from it" },
] as const;

export function demoAccounts(o: OrgSpec) {
  const yearEnd = lastYearEnd(o.yearEnd);
  const turnover = Math.round(o.sites.reduce((a, s) => a + s.base, 0) * 52 * 0.96);
  const make = (t: number) => {
    const cos = Math.round(t * (1 - o.sites.reduce((a, s) => a + s.gp, 0) / o.sites.length / 100));
    const admin = Math.round(t * 0.545), interest = Math.round(t * 0.006), dep = Math.round(t * 0.04), allow = Math.round(t * 0.05);
    const pbt = t - cos - admin - interest;
    const chargeable = pbt + dep - allow;
    const tax = Math.round(chargeable * 0.25);
    const fa = Math.round(t * 0.32), stock = Math.round(t * 0.011), debtors = Math.round(t * 0.024), cash = Math.round(t * 0.065);
    const creditors = Math.round(t * 0.11) + tax, loans = Math.round(t * 0.09);
    const nca = stock + debtors + cash - creditors;
    const net = fa + nca - loans;
    return { t, cos, admin, interest, pbt, tax, dep, allow, chargeable, fa, stock, debtors, cash, creditors, nca, loans, net };
  };
  const a = make(turnover), b = make(Math.round(turnover * 0.88));
  const pl: Line[] = [
    { key: "turnover", line: "Turnover", now: a.t, prior: b.t },
    { key: "cos", line: "Cost of sales", now: -a.cos, prior: -b.cos },
    { key: "gp", line: "Gross profit", now: a.t - a.cos, prior: b.t - b.cos, total: true },
    { key: "admin", line: "Administrative expenses", now: -a.admin, prior: -b.admin },
    { key: "op", line: "Operating profit", now: a.t - a.cos - a.admin, prior: b.t - b.cos - b.admin, total: true },
    { key: "interest", line: "Interest payable", now: -a.interest, prior: -b.interest },
    { key: "pbt", line: "Profit before tax", now: a.pbt, prior: b.pbt, total: true },
    { key: "tax", line: "Tax on profit", now: -a.tax, prior: -b.tax },
    { key: "pat", line: "Profit for the year", now: a.pbt - a.tax, prior: b.pbt - b.tax, total: true },
  ];
  const share = 10_000; // £100 of ordinary shares
  const bs: Line[] = [
    { key: "fa", line: "Tangible fixed assets", now: a.fa, prior: b.fa },
    { key: "stock", line: "Stock", now: a.stock, prior: b.stock },
    { key: "debtors", line: "Debtors", now: a.debtors, prior: b.debtors },
    { key: "cash", line: "Cash at bank and in hand", now: a.cash, prior: b.cash },
    { key: "creditors", line: "Creditors due within one year", now: -a.creditors, prior: -b.creditors },
    { key: "nca", line: "Net current assets", now: a.nca, prior: b.nca, total: true },
    { key: "loans", line: "Creditors due after one year", now: -a.loans, prior: -b.loans },
    { key: "net", line: "Net assets", now: a.net, prior: b.net, total: true },
    { key: "share", line: "Called up share capital", now: share, prior: share },
    { key: "reserve", line: "Profit and loss account", now: a.net - share, prior: b.net - share },
    { key: "funds", line: "Shareholders' funds", now: a.net, prior: b.net, total: true },
  ];
  const ct600 = { profits: a.pbt, addBack: a.dep, allowances: a.allow, chargeable: a.chargeable, tax: a.tax, payBy: addMonths(yearEnd, 9, 1), fileBy: addMonths(yearEnd, 12) };
  return { yearEnd, pl, bs, ct600 };
}

function mapLive(s: SignalStatutory) {
  const keys = (r: Record<string, number>) => Object.keys(r);
  const label = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
  const lines = (now: Record<string, number>, prior: Record<string, number> = {}) => keys(now).map((k) => ({ key: k, line: label(k), now: now[k], prior: prior[k] ?? 0 }));
  return {
    yearEnd: s.fy.end, pl: lines(s.accounts.pl, s.accounts.cmp?.pl), bs: lines(s.accounts.bs, s.accounts.cmp?.bs),
    ct600: { profits: s.ct600.profits, addBack: 0, allowances: 0, chargeable: s.ct600.profits, tax: s.ct600.tax, payBy: s.ct600.payBy, fileBy: s.ct600.fileBy },
  };
}

export async function loadYearEnd(o: OrgSpec): Promise<YearEnd> {
  let base = demoAccounts(o);
  let source: Source = { product: "signal", live: false, asAt: "2026-11-30T07:00:00Z" };
  let liveRequests: { key: string; title: string; state: RequestItem["state"] }[] | null = null;
  if (isLive("signal")) {
    source = { product: "signal", live: true, asAt: new Date().toISOString() };
    try {
      const [s, r] = await Promise.all([liveStatutory(o.refs), liveYearEndRequests(o.refs)]);
      base = mapLive(s);
      liveRequests = r;
    } catch (e) {
      source.error = e instanceof ConnectorError ? e.message : "Could not be read.";
      base = { ...base, pl: [], bs: [] };
      liveRequests = [];
    }
  }
  const id = "fy-" + base.yearEnd;
  const chDue = addMonths(base.yearEnd, 9);
  const figures = fingerprint(base);
  const team = o.team;

  // Signatures: the latest decision for each, with the figures it was given against. A
  // signature over figures that have since moved has lapsed, as in Signal.
  const sig = async (what: "accounts" | "ct600"): Promise<Signature | null> => {
    const [e] = await store().events<{ state: string; note?: string }>({ orgId: o.id, kinds: ["decision"], key: `${what}:${id}`, limit: 1 });
    if (e && e.data.state === "filed") {
      const f = String(e.data.note ?? "").replace(/^figures:/, "");
      return { by: e.actor?.name ?? "", at: e.at, figures: f, lapsed: Boolean(f) && f !== figures };
    }
    // A year whose Companies House date has passed was signed before WS One: seeded as such.
    if (o.demo && chDue < TODAY) {
      const owner = peopleIn(o.id).find((p) => p.memberships.some((m) => m.orgId === o.id && m.role === "owner"));
      const at = addMonths(base.yearEnd, 8, 18) + "T10:00:00Z";
      return { by: owner?.name ?? "The director", at, figures, lapsed: false };
    }
    return null;
  };
  const [accounts, ct600] = await Promise.all([sig("accounts"), sig("ct600")]);

  const files = await store().listFiles(o.id, "yearend");
  const signedBefore = o.demo && chDue < TODAY;
  const SEED: Record<string, RequestItem["state"]> = signedBefore ? {} : { bank: "accepted", loans: "received" };
  const requests: RequestItem[] = liveRequests
    ? liveRequests.map((r) => ({ key: r.key, title: r.title, detail: "", state: r.state, files: files.filter((f) => f.ref === r.key) }))
    : REQUESTS.map((r) => {
        const mine = files.filter((f) => f.ref === r.key);
        const seeded = signedBefore ? "accepted" : SEED[r.key] ?? "requested";
        return { ...r, files: mine, state: seeded === "accepted" ? "accepted" : mine.length || seeded === "received" ? "received" : "requested" };
      });

  return {
    id, source, entity: o.name.replace(/ Group$/, "") + " Limited", yearEnd: base.yearEnd, yearStart: addMonths(base.yearEnd, -12, 1), chDue,
    pl: base.pl, bs: base.bs, ct600: base.ct600, figures, signed: { accounts, ct600 }, requests,
    checks: base.pl.length ? [
      { key: "tb", title: "Trial balance balances", state: "pass", reviewedBy: team[3].name },
      { key: "bank", title: "Bank reconciled at the year end", state: "pass", reviewedBy: team[3].name },
      { key: "stock", title: "Stock counts agreed to the ledger", state: "pass", reviewedBy: team[3].name },
      { key: "fa", title: "Fixed asset register agrees to the ledger", state: "pass", reviewedBy: team[3].name },
      { key: "payroll", title: "Payroll and pension control accounts clear", state: "pass", reviewedBy: team[1].name },
      { key: "vat", title: "VAT control agrees to the returns filed", state: "pass", reviewedBy: team[2].name },
      { key: "dla", title: "Director loan account reviewed", state: "pass", reviewedBy: team[0].name },
      { key: "ar", title: "Analytical review explained", state: "pass", reviewedBy: team[0].name },
    ] : [],
  };
}

// The 13-week cash forecast. Pure: no server-only import, no clock, no store, so the
// tests drive it directly and the page, the alerts and the Monday briefing all read the
// same figures. Money is integer pence throughout; every split is rounded to the penny
// and the remainder kept, so a week's lines add up to its totals exactly.

import type { Portal } from "../portal/types";

export type CashCategory =
  | "Takings" | "Service charge" | "Debtors"
  | "Supplier bills" | "Expected supplier spend" | "Overheads" | "Payroll" | "Tronc"
  | "PAYE and NI" | "Pension" | "VAT" | "Corporation tax" | "Rent" | "Loan" | "What if";

export const INFLOWS: CashCategory[] = ["Takings", "Service charge", "Debtors"];

export interface CashLine { category: CashCategory; label: string; amount: number; date: string }

export interface CashInputs {
  start: string; // a Monday, YYYY-MM-DD
  weeks: number;
  opening: number;
  salesExVat: number[]; // forecast takings ex VAT for each week
  lastWeekSalesExVat: number; // the card money from last week that lands in week one
  vatOnSales: number; // share of takings that carries VAT at 20% (food is partly zero rated)
  cardShare: number; // share of takings paid by card, settled two days later
  scheduled: CashLine[]; // dated payments and receipts known now (bills, tax, payroll, rent, debtors)
  expectedSupplierWeekly: number[]; // what suppliers will bill and fall due each week, bills in hand included
  overheadRatio: number; // controllable and non-controllable costs paid weekly, share of sales ex VAT
  serviceChargeWeekly: number[]; // service charge collected for the tronc, by week
  notes: string[];
}

export interface Levers {
  salesChangePct: number; // applied to every week's takings
  delayBillsDays: number; // supplier bills in hand paid this many days later
  extraSpend: number; // a one-off payment, in pence
  extraWeek: number; // in this week (1-based)
}

export const NO_LEVERS: Levers = { salesChangePct: 0, delayBillsDays: 0, extraSpend: 0, extraWeek: 1 };

export interface CashWeek {
  n: number; start: string; end: string;
  opening: number; ins: CashLine[]; outs: CashLine[]; totalIn: number; totalOut: number; closing: number;
  byCategory: Partial<Record<CashCategory, number>>;
}

export interface CashForecast {
  weeks: CashWeek[];
  opening: number;
  closing: number;
  low: { n: number; start: string; closing: number; causes: CashLine[] };
  floor: number;
  belowFloor: CashWeek[];
  totalIn: number;
  totalOut: number;
  levers: Levers;
  notes: string[];
}

const DAY = 86_400_000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY);
const pct = (amount: number, p: number) => Math.round((amount * p) / 100);

// Which forecast week (0-based) a date falls in, or -1 outside the horizon. A date before
// the start (overdue) is paid in week one.
export function weekOf(start: string, weeks: number, date: string): number {
  const d = daysBetween(start, date);
  if (d < 0) return 0;
  const w = Math.floor(d / 7);
  return w < weeks ? w : -1;
}

export function forecast(input: CashInputs, floor: number, levers: Levers = NO_LEVERS): CashForecast {
  const W = input.weeks;
  const lines: CashLine[][] = Array.from({ length: W }, () => []);
  const put = (w: number, l: CashLine) => { if (w >= 0 && w < W && l.amount !== 0) lines[w].push(l); };
  const weekStart = (w: number) => addDays(input.start, w * 7);

  // Takings: ex VAT grossed up for the VAT customers pay, then split between cash and
  // card. Card money settles two days later, so two-sevenths of a week's card money lands
  // the week after; week one receives the tail of last week's.
  const gross = (exVat: number) => exVat + Math.round(exVat * input.vatOnSales * 0.2);
  const sales = input.salesExVat.map((s) => s + pct(s, levers.salesChangePct));
  const tail = (g: number) => Math.round(g * input.cardShare * 2 / 7);
  for (let w = 0; w < W; w++) {
    const g = gross(sales[w]);
    const prevTail = w === 0 ? tail(gross(input.lastWeekSalesExVat)) : tail(gross(sales[w - 1]));
    put(w, { category: "Takings", label: "Card and cash takings, net of card settlement timing", amount: g - tail(g) + prevTail, date: weekStart(w) });
    put(w, { category: "Service charge", label: "Service charge collected for the tronc", amount: input.serviceChargeWeekly[w] ?? 0, date: weekStart(w) });
    // Overheads run with trade: utilities, cleaning, card fees, marketing, insurance.
    put(w, { category: "Overheads", label: "Running costs, paid weekly", amount: -pct(sales[w], input.overheadRatio * 100), date: weekStart(w) });
  }

  // Dated items. Bills in hand can be moved by the delay lever; nothing else can.
  const billsByWeek = Array(W).fill(0) as number[];
  for (const l of input.scheduled) {
    const date = l.category === "Supplier bills" && levers.delayBillsDays ? addDays(l.date, levers.delayBillsDays) : l.date;
    const w = weekOf(input.start, W, date);
    if (w < 0) continue;
    put(w, { ...l, date });
    if (l.category === "Supplier bills") billsByWeek[w] += -l.amount;
  }

  // Suppliers who have not billed yet: what they usually bill, less the bills already in hand
  // for that week, so a bill is never counted twice.
  for (let w = 0; w < W; w++) {
    const expected = Math.round((input.expectedSupplierWeekly[w] ?? 0) * (1 + levers.salesChangePct / 100));
    const rest = expected - billsByWeek[w];
    if (rest > 0) put(w, { category: "Expected supplier spend", label: "Regular suppliers yet to bill, on their usual terms", amount: -rest, date: weekStart(w) });
  }

  if (levers.extraSpend > 0) {
    const w = Math.min(W, Math.max(1, Math.round(levers.extraWeek))) - 1;
    put(w, { category: "What if", label: "One-off payment you are testing", amount: -levers.extraSpend, date: weekStart(w) });
  }

  let running = input.opening;
  const weeks: CashWeek[] = lines.map((ls, w) => {
    const ins = ls.filter((l) => l.amount > 0).sort((a, b) => b.amount - a.amount);
    const outs = ls.filter((l) => l.amount < 0).sort((a, b) => a.amount - b.amount);
    const totalIn = ins.reduce((a, l) => a + l.amount, 0);
    const totalOut = -outs.reduce((a, l) => a + l.amount, 0);
    const byCategory: Partial<Record<CashCategory, number>> = {};
    for (const l of ls) byCategory[l.category] = (byCategory[l.category] ?? 0) + l.amount;
    const opening = running;
    running = opening + totalIn - totalOut;
    return { n: w + 1, start: weekStart(w), end: addDays(weekStart(w), 6), opening, ins, outs, totalIn, totalOut, closing: running, byCategory };
  });

  const lowWeek = weeks.reduce((lo, w) => (w.closing < lo.closing ? w : lo), weeks[0]);
  // The causes are the low week's biggest payments, grouped by category.
  const grouped = new Map<CashCategory, CashLine>();
  for (const l of lowWeek.outs) {
    const g = grouped.get(l.category);
    grouped.set(l.category, g ? { ...g, amount: g.amount + l.amount, label: g.label === l.label ? g.label : categoryWords(l.category) } : { ...l });
  }
  const causes = [...grouped.values()].sort((a, b) => a.amount - b.amount).slice(0, 3);

  return {
    weeks, opening: input.opening, closing: running,
    low: { n: lowWeek.n, start: lowWeek.start, closing: lowWeek.closing, causes },
    floor, belowFloor: weeks.filter((w) => w.closing < floor),
    totalIn: weeks.reduce((a, w) => a + w.totalIn, 0), totalOut: weeks.reduce((a, w) => a + w.totalOut, 0),
    levers, notes: input.notes,
  };
}

const WORDS: Partial<Record<CashCategory, string>> = {
  "Supplier bills": "Supplier bills in hand", "Expected supplier spend": "Suppliers yet to bill", Payroll: "Pay runs",
  "PAYE and NI": "PAYE and NI to HMRC", VAT: "VAT to HMRC", "Corporation tax": "Corporation tax instalment",
};
export const categoryWords = (c: CashCategory) => WORDS[c] ?? c;

// Seasonal shape for the weeks ahead from 30 Nov: the Christmas build, the week of
// Christmas itself, the January dip and the recovery. Applied to the budget run rate.
export const SEASON = [1.04, 1.1, 1.18, 1.26, 0.92, 0.78, 0.74, 0.8, 0.84, 0.88, 0.92, 0.95, 0.97];

const nextDow = (iso: string, dow: number) => { const d = new Date(iso + "T12:00:00Z").getUTCDay(); return addDays(iso, (dow - d + 7) % 7); };

// The inputs a group's portal gives, with the demonstration assumptions written down in
// notes so the page can say what the forecast rests on. A live connection replaces the
// pieces it knows (bills and expected spend from Autonomous AP, balances from Signal).
export function inputsFromPortal(p: Portal, opts: { start?: string; weeks?: number; expectedSupplierWeekly?: number[]; billsDue?: CashLine[] } = {}): CashInputs {
  const start = opts.start ?? "2026-11-30";
  const W = opts.weeks ?? 13;
  const notes: string[] = [];
  const opening = p.books.cash.reduce((a, c) => a + c.balance, 0);
  if (!p.books.cash.length) notes.push("No bank balances to start from, so the forecast starts at nought.");

  // Takings: the budget's run rate, scaled by how the last four weeks ran against budget,
  // shaped for the season.
  const t = p.performance.trend;
  let salesExVat: number[] = Array(W).fill(0);
  let lastWeek = 0;
  if (t.length >= 4) {
    const last4 = t.slice(-4);
    const ratio = last4.reduce((a, w) => a + w.sales, 0) / Math.max(1, last4.reduce((a, w) => a + w.budget, 0));
    const run = t[t.length - 1].budget;
    salesExVat = Array.from({ length: W }, (_, i) => Math.round(run * ratio * (SEASON[i] ?? 1)));
    lastWeek = t[t.length - 1].sales;
    notes.push(`Takings follow the budget's run rate, ${Math.round((ratio - 1) * 1000) / 10}% ${ratio >= 1 ? "ahead" : "behind"} as the last four weeks ran, shaped for Christmas and January.`);
  } else notes.push("No sales trend to forecast takings from, so takings are left out.");

  const gpPct = p.performance.sites.length
    ? p.performance.sites.reduce((a, s) => a + s.gpPct * s.sales, 0) / Math.max(1, p.performance.sites.reduce((a, s) => a + s.sales, 0))
    : 70;
  const costRatio = 1 - gpPct / 100;

  const scheduled: CashLine[] = [];
  // Supplier bills in hand that are still to pay (approved or waiting), on their due dates.
  const bills = opts.billsDue ?? p.bills.items.filter((b) => b.status !== "rejected" && b.status !== "posted").map((b) => ({ category: "Supplier bills" as const, label: b.supplier, amount: -b.total, date: b.due }));
  scheduled.push(...bills);

  // Expected supplier spend: food and drink at the cost ratio, plus VAT on the drink half,
  // falling due about four weeks after it is bought.
  const expectedSupplierWeekly = opts.expectedSupplierWeekly ?? Array.from({ length: W }, (_, i) => {
    const boughtWeek = i - 4;
    const s = boughtWeek >= 0 ? salesExVat[boughtWeek] : (t.length ? t[t.length + boughtWeek]?.sales ?? 0 : 0);
    return Math.round(s * costRatio * 1.1);
  });

  // Payroll: weekly runs on Fridays, salaried on the 27th (the last working day before, if
  // a weekend). The next weekly run is the one waiting for approval; later weeks follow it
  // with the season.
  const weekly = p.payroll.runs.filter((r) => r.frequency === "Weekly" && r.status !== "paid" && r.status !== "rejected").sort((a, b) => a.payDate.localeCompare(b.payDate))[0]
    ?? p.payroll.runs.find((r) => r.frequency === "Weekly");
  if (weekly) {
    let pay = weekly.payDate < start ? nextDow(start, 5) : weekly.payDate;
    for (let i = 0; i < W + 1; i++, pay = addDays(pay, 7)) {
      if (weekOf(start, W, pay) < 0) break;
      const season = 0.85 + 0.15 * (SEASON[weekOf(start, W, pay)] ?? 1);
      scheduled.push({ category: "Payroll", label: i === 0 ? `${weekly.label} pay run` : "Weekly pay run", amount: -(i === 0 ? weekly.net : Math.round(weekly.net * season)), date: pay });
    }
  } else notes.push("No weekly pay run to follow, so weekly pay is left out.");
  const monthly = p.payroll.runs.find((r) => r.frequency === "Monthly");
  if (monthly) {
    for (const m of ["2026-12-24", "2027-01-27", "2027-02-26"]) scheduled.push({ category: "Payroll", label: "Salaried pay run", amount: -monthly.net, date: m });
  }

  // Tax: what is already prepared, on its due date; then the months after at the same rate.
  for (const d of p.tax.deadlines) {
    if (d.amount === null || d.state === "paid") continue;
    const category: CashCategory | null = d.kind === "PAYE" ? "PAYE and NI" : d.kind === "Pension" ? "Pension" : d.kind === "VAT" ? "VAT" : d.kind === "Corporation tax" ? "Corporation tax" : null;
    if (!category) continue;
    scheduled.push({ category, label: d.label, amount: -d.amount, date: d.due });
    if (d.kind === "PAYE") for (const [m, due] of [[9, "2027-01-22"], [10, "2027-02-22"]] as const) scheduled.push({ category, label: `PAYE and NI, month ${m}`, amount: -d.amount, date: due });
    if (d.kind === "Pension") for (const due of ["2027-01-19", "2027-02-19"]) scheduled.push({ category, label: "Pension contributions", amount: -d.amount, date: due });
  }

  // Tronc: collected through the month as service charge, paid out through the pay run on
  // the second Friday of the next month.
  const tr = p.payroll.tronc.find((x) => x.status === "draft") ?? p.payroll.tronc[0];
  const serviceChargeWeekly = Array(W).fill(0) as number[];
  if (tr) {
    for (let w = 0; w < W; w++) serviceChargeWeekly[w] = Math.round((tr.pot * 12 / 52) * (SEASON[w] ?? 1));
    for (const [label, date, scale] of [[tr.period, "2026-12-11", 1], ["December 2026 tronc", "2027-01-08", 1.2], ["January 2027 tronc", "2027-02-12", 0.8]] as const)
      scheduled.push({ category: "Tronc", label: `${label} paid to the team`, amount: -Math.round(tr.pot * scale), date });
  }

  // Rent on the quarter day, and the fit-out loan on the first of each month: both scale
  // with the size of the group.
  const scale = opening > 0 ? opening / 48_048_970 : 1;
  scheduled.push({ category: "Rent", label: "Quarter's rent, all sites", amount: -Math.round(13_800_000 * scale), date: "2026-12-25" });
  for (const d of ["2026-12-01", "2027-01-01", "2027-02-01"]) scheduled.push({ category: "Loan", label: "Fit-out loan repayment", amount: -Math.round(1_850_000 * scale), date: d });
  notes.push("Rent is the quarter's rent on 25 Dec; the fit-out loan is repaid on the first of each month.");

  // Debtors: what is owed now arrives over the next three weeks; overdue amounts are left out.
  for (const d of p.books.debtors) {
    const due = d.total - d.overdue;
    if (due <= 0) continue;
    const parts = [Math.round(due / 2), Math.round(due / 3)];
    parts.push(due - parts[0] - parts[1]);
    parts.forEach((a, i) => scheduled.push({ category: "Debtors", label: d.name, amount: a, date: addDays(start, 2 + i * 7) }));
  }

  return { start, weeks: W, opening, salesExVat, lastWeekSalesExVat: lastWeek, vatOnSales: 0.9, cardShare: 0.86, scheduled, expectedSupplierWeekly, overheadRatio: 0.24, serviceChargeWeekly, notes };
}

// Reads the levers from the page's query, refusing anything outside sensible bounds.
export function parseLevers(q: Record<string, string | string[] | undefined>): Levers {
  const num = (k: string) => { const v = Number(Array.isArray(q[k]) ? q[k]![0] : q[k]); return Number.isFinite(v) ? v : 0; };
  // Pounds to pence by the digits, never by multiplying a float.
  const pounds = String(Array.isArray(q.extra) ? q.extra[0] : q.extra ?? "").replace(/[£,\s]/g, "");
  const m = pounds.match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  const extra = m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : 0;
  return {
    salesChangePct: Math.max(-50, Math.min(50, num("sales"))),
    delayBillsDays: Math.max(0, Math.min(60, Math.round(num("delay")))),
    extraSpend: Math.min(extra, 1_000_000_000),
    extraWeek: Math.max(1, Math.min(13, Math.round(num("week")) || 1)),
  };
}

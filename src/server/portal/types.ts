// The shapes WS One shows a client. Every product's connector maps its own API
// into these, so a screen never knows which system a figure came from, only that
// it came from one (Source). Money is integer pence, as in the deal room.

export type ProductKey = "insights" | "teampay" | "autoap" | "signal" | "wsop";

export interface Source {
  product: ProductKey;
  live: boolean; // false: demonstration figures, labelled as such on screen
  asAt: string; // ISO time of the figures
  error?: string; // a live product that failed: the screen says so and shows nothing invented
}

export interface Site { id: string; name: string; area: string; opened: string }

export interface Org {
  id: string;
  name: string;
  sites: Site[];
  yearEnd: string;
  team: { name: string; role: string; email: string; initials: string }[];
}

export interface WeekPoint { weekEnding: string; sales: number; budget: number; lastYear: number }

export interface SiteWeek {
  siteId: string;
  sales: number; budget: number; lastYear: number;
  gpPct: number; labourPct: number; primeCostPct: number;
  covers: number; spendPerHead: number;
}

export interface Performance {
  source: Source;
  weekEnding: string;
  trend: WeekPoint[]; // twelve weeks, oldest first, group total
  bySite: Record<string, WeekPoint[]>;
  sites: SiteWeek[]; // last week
  pl: { line: string; actual: number; budget: number; kind: "income" | "cost" | "total"; pct?: boolean }[];
  commentary: string[];
}

export type PayRunStatus = "draft" | "pending" | "approved" | "rejected" | "scheduled" | "paid";

export interface PayRun {
  id: string; label: string; frequency: "Weekly" | "Monthly";
  periodStart: string; periodEnd: string; payDate: string; approveBy: string | null;
  status: PayRunStatus; employees: number;
  gross: number; tax: number; ni: number; pension: number; net: number; employerCost: number;
  changes: { label: string; detail: string }[];
  approvalRequestId?: string; // TeamPay's approval request, needed to approve from WS One
}

export interface Tronc {
  id: string; period: string; status: "draft" | "approved" | "exported";
  pot: number; points: number; perPoint: number; members: number;
}

export interface Payroll {
  source: Source;
  runs: PayRun[];
  tronc: Tronc[];
  headcount: { siteId: string; employees: number; starters: number; leavers: number }[];
  leaveRequests: { name: string; site: string; dates: string; days: number }[];
}

export type BillStatus = "pending" | "approved" | "rejected" | "on_hold" | "posted";

export interface Bill {
  id: string; supplier: string; number: string; siteId: string; category: string;
  date: string; due: string; net: number; vat: number; total: number;
  status: BillStatus; flags: string[]; level: string;
}

export interface Bills {
  source: Source;
  items: Bill[];
  nextPaymentRun: { date: string; bills: number; total: number };
  capturedThisWeek: number; autoApproved: number; medianHoursToApprove: number;
  topSuppliers: { name: string; spend: number }[]; // last 30 days
}

export interface Books {
  source: Source;
  lockedThrough: string;
  close: { period: string; day: number; of: number; startsOn: string; lastPackDay: number;
    steps: { label: string; owner: string; state: "done" | "doing" | "todo" | "waiting"; note?: string }[] };
  cash: { account: string; bank: string; balance: number }[];
  cashTrend: { date: string; balance: number }[];
  debtors: { name: string; total: number; overdue: number }[];
  queries: { id: string; question: string; amount: number | null; asked: string }[];
}

export interface Deadline {
  id: string; kind: "VAT" | "PAYE" | "Corporation tax" | "Companies House" | "Pension" | "Business rates";
  label: string; due: string; amount: number | null;
  state: "ready_to_sign" | "prepared" | "in_progress" | "filed" | "paid";
  owner: string;
}

export interface VatReturn {
  id: string; period: string; due: string;
  boxes: { box: number; label: string; value: number }[];
  state: "ready_to_sign" | "filed";
}

export interface Tax { source: Source; deadlines: Deadline[]; vat: VatReturn }

export interface Doc { id: string; title: string; kind: string; date: string; size: string; from: string; product: ProductKey; needsSignature?: boolean }

export interface Thread {
  id: string; subject: string; status: "open" | "waiting_on_you" | "resolved";
  messages: { from: string; side: "WS" | "CLIENT"; at: string; text: string }[];
}

export interface Portal {
  org: Org;
  performance: Performance;
  payroll: Payroll;
  bills: Bills;
  books: Books;
  tax: Tax;
  documents: Doc[];
  threads: Thread[];
}

export interface Action {
  id: string; product: ProductKey; title: string; detail: string; amount: number | null;
  due: string | null; href: string; urgency: "now" | "soon" | "later";
}

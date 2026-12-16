import type { OrgSpec } from "../orgs";
import type { Letter, Service, WsInvoice } from "../connectors/wsop";

// What Williams, Stanley & Co does for a group, what it costs, the letter that sets it,
// the firm's invoices, and the packs a client can rate. Services follow WSOP's rate card
// shape (code, name, service line, how often it recurs, list price, what it includes).
// Money is integer pence, ex VAT unless named otherwise.

export interface Pack { key: string; title: string; delivered: string; day: number }
export interface Engagement {
  services: Service[];
  monthly: number; // recurring cost a month: monthly fees plus a twelfth of the annual ones
  letter: Letter | null;
  currentLetter: { title: string; signed: string; signedBy: string };
  invoices: WsInvoice[];
  packs: Pack[];
  history: { key: string; score: number; comment: string; by: string; at: string }[]; // ratings before WS One kept them
}

export const VAT_RATE = 0.2;

export function buildEngagement(o: OrgSpec): Engagement {
  const n = o.sites.length;
  const people = o.sites.reduce((a, s) => a + Math.round(s.base / 93_000), 0);
  const S = (code: string, name: string, serviceLine: string, frequency: Service["frequency"], price: number | null, includes: string[]): Service => ({ code, name, serviceLine, frequency, price, includes });
  const services: Service[] = [
    S("MA-3DC", "Management accounts with the three-day close", "Accounts", "monthly", 180_000 + n * 26_000, ["The month closed and the pack issued by working day 3", "Commentary on every site", "A monthly review call with your client director"]),
    S("WF-01", "Weekly flash", "Reporting", "monthly", 12_500 * n + 15_000, ["Every Monday by 10:00", "Sales, GP, labour and prime cost by site, against budget and last year"]),
    S("INS-LIC", "WS Insights and WS One", "Reporting", "monthly", 39_500, ["Dashboards, board packs and daily dish for everyone you name", "WS One for every person in your group"]),
    S("PAY-PS", "Payroll, weekly and monthly", "Payroll", "monthly", people * 800, ["Pay runs, payslips, RTI to HMRC, pensions and P60s", `Priced at £8.00 a payslip, about ${people} people`]),
    S("TRC-ADM", "Tronc administration", "Payroll", "monthly", 35_000, ["Running your scheme to the Employment (Allocation of Tips) Act", "The troncmaster's records kept for HMRC"]),
    S("AP-AUTO", "Autonomous AP", "Accounts", "monthly", 18_000 * n + 17_000, ["Bills captured from email, uploads and supplier portals", "Coding, duplicate and bank detail checks before they reach you"]),
    S("VAT-Q", "VAT returns", "Tax", "annual", 240_000, ["Four returns a year, filed under Making Tax Digital", "A review of each return before you sign"]),
    S("SA-CT600", "Statutory accounts and corporation tax return", "Tax", "annual", 650_000 + n * 75_000, ["Accounts to FRS 102, filed at Companies House", "The CT600 and its computation, filed with HMRC"]),
    S("BP-Q", "Quarterly board pack", "Reporting", "annual", 480_000, ["Four board packs a year with commentary", "Attendance at one board meeting a year"]),
    S("ADV-HR", "Advisory hours", "Advisory", "once", null, ["By agreement, for projects such as a new site or a refinancing"]),
  ];
  const monthly = services.reduce((a, s) => a + (s.price === null ? 0 : s.frequency === "monthly" ? s.price : s.frequency === "annual" ? Math.round(s.price / 12) : 0), 0);
  const monthlyFees = services.filter((s) => s.frequency === "monthly").reduce((a, s) => a + (s.price ?? 0), 0);
  const inv = (number: string, issued: string, due: string, net: number, status: WsInvoice["status"], description: string): WsInvoice => {
    const vat = Math.round(net * VAT_RATE);
    return { number, issued, due, net, vat, total: net + vat, status, description };
  };
  const jan = o.yearEnd.toLowerCase().includes("december");
  const fyNext = jan ? "2027" : "2027 to 2028";
  const prefix = o.id.toUpperCase();
  return {
    services, monthly,
    letter: {
      id: `el-${o.id}-${jan ? "2027" : "2027-28"}`, title: `Engagement letter, ${fyNext}`,
      effectiveFrom: jan ? "2027-01-01" : "2027-04-01", signBy: jan ? "2026-12-18" : "2027-03-15", status: "sent",
      changes: [
        "Payroll moves from £8.00 to £8.40 a payslip, in line with inflation.",
        "WS One is included for every person in your group at no extra charge.",
        "The weekly flash adds prime cost and spend a head by site.",
        "Benchmarks against similar groups, if you consent to your figures joining the peer set anonymously.",
      ],
    },
    currentLetter: { title: `Engagement letter, ${jan ? "2026" : "2026 to 2027"}`, signed: jan ? "2025-12-15" : "2026-04-02", signedBy: "The owner" },
    invoices: [
      inv(`${prefix}-2026-11`, "2026-11-01", "2026-11-15", monthlyFees, "paid", "Monthly services, November"),
      inv(`${prefix}-2026-AC`, "2026-11-20", "2026-12-20", services.find((s) => s.code === "SA-CT600")!.price!, "due", `Statutory accounts and CT600, year to ${jan ? "31 Dec 2025" : "31 Mar 2026"}`),
      inv(`${prefix}-2026-10`, "2026-10-01", "2026-10-15", monthlyFees, "paid", "Monthly services, October"),
      inv(`${prefix}-2026-Q3`, "2026-10-01", "2026-10-15", Math.round(services.find((s) => s.code === "BP-Q")!.price! / 4), "paid", "Board pack, quarter 2"),
      inv(`${prefix}-2026-09`, "2026-09-01", "2026-09-15", monthlyFees, "paid", "Monthly services, September"),
    ],
    packs: [
      { key: "pack:2026-10", title: "October management pack", delivered: "2026-11-04", day: 3 },
      { key: "pack:2026-09", title: "September management pack", delivered: "2026-10-05", day: 3 },
      { key: "pack:2026-08", title: "August management pack", delivered: "2026-09-03", day: 3 },
    ],
    history: [
      { key: "pack:2026-09", score: 5, comment: "Clear on the Bath labour issue, and early.", by: "The owner", at: "2026-10-06T09:12:00Z" },
      { key: "pack:2026-08", score: 4, comment: "Good. Would like the supplier price movements in the pack itself.", by: "Finance director", at: "2026-09-04T17:40:00Z" },
    ],
  };
}

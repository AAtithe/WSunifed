import "server-only";
import type { OrgSpec } from "../orgs";
import type { Portal, WeekPoint } from "./types";

// Demonstration figures, built from a group's spec. Deterministic, so a screenshot today
// matches one tomorrow. Shown with a "Demonstration figures" label wherever a product
// connector is not live. Every money figure is integer pence.

export const AS_AT = "2026-11-30T07:00:00Z";
const src = (product: Portal["performance"]["source"]["product"]) => ({ product, live: false, asAt: AS_AT });

export const WEEKS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 10, 29 - (11 - i) * 7)).toISOString().slice(0, 10));
const SHAPE = [1.02, 0.99, 0.97, 1.0, 0.96, 0.95, 0.98, 0.97, 1.01, 1.04, 1.06, 1.1];
const NOISE = [0.6, -1.1, 0.8, -0.4, 1.3, -0.9, 0.2, 1.1, -0.6, 0.9, -0.3, 1.4];

function series(base: number, k: number): WeekPoint[] {
  return WEEKS.map((weekEnding, i) => ({
    weekEnding,
    sales: Math.round(base * SHAPE[i] * (1 + (NOISE[(i + k) % 12] / 100) * 2.2)),
    budget: Math.round(base * (0.97 + i * 0.006)),
    lastYear: Math.round(base * SHAPE[i] * (0.9 + ((k + i) % 4) * 0.012)),
  }));
}

// Pay figures that add up: net = gross - tax - NI - pension, by construction.
function payRun(gross: number, taxPct: number) {
  const tax = Math.round(gross * taxPct), ni = Math.round(gross * 0.0672), pension = Math.round(gross * 0.03);
  return { gross, tax, ni, pension, net: gross - tax - ni - pension, employerCost: Math.round(gross * 1.127) };
}

export function buildDemo(o: OrgSpec): Portal {
  const S = o.sites;
  const scale = S.reduce((a, s) => a + s.base, 0) / 17_550_000; // Harbour & Vine is 1
  const m = (pence: number) => Math.round(pence * scale);
  const bySite = Object.fromEntries(S.map((s, k) => [s.id, series(s.base, k * 3)]));
  const trend: WeekPoint[] = WEEKS.map((weekEnding, i) => ({
    weekEnding,
    sales: S.reduce((a, s) => a + bySite[s.id][i].sales, 0),
    budget: S.reduce((a, s) => a + bySite[s.id][i].budget, 0),
    lastYear: S.reduce((a, s) => a + bySite[s.id][i].lastYear, 0),
  }));
  const sitesWeek = S.map((s) => {
    const w = bySite[s.id][11];
    const covers = Math.round(s.covers * 3.4);
    return { siteId: s.id, sales: w.sales, budget: w.budget, lastYear: w.lastYear, gpPct: s.gp, labourPct: s.lab, primeCostPct: +(100 - s.gp + s.lab).toFixed(1), covers, spendPerHead: Math.round(w.sales / covers) };
  });
  const T = trend[11];
  const gpAvg = S.reduce((a, s) => a + s.gp * bySite[s.id][11].sales, 0) / T.sales;
  const labAvg = S.reduce((a, s) => a + s.lab * bySite[s.id][11].sales, 0) / T.sales;
  const cos = Math.round(T.sales * (1 - gpAvg / 100)), labour = Math.round(T.sales * labAvg / 100);
  const control = Math.round(T.sales * 0.142), nonControl = Math.round(T.sales * 0.118);
  const bCos = Math.round(T.budget * 0.29), bLab = Math.round(T.budget * 0.295), bCon = Math.round(T.budget * 0.14), bNon = Math.round(T.budget * 0.12);
  const worstLab = [...S].sort((a, b) => b.lab - a.lab)[0];
  const ahead = sitesWeek.filter((x) => x.sales >= x.budget).length;
  const [s0, s1, s2, s3] = [S[0], S[1], S[2], S[3] ?? S[0]];
  const sup = o.suppliers;
  const lead = o.team[0], payLead = o.team[1], tax = o.team[2], ma = o.team[3];
  const headcount = S.map((s, i) => ({ siteId: s.id, employees: Math.round(s.base / 93_000), starters: [1, 1, 1, 2, 0][i % 5], leavers: [1, 0, 1, 0, 1][i % 5] }));
  const people = headcount.reduce((a, h) => a + h.employees, 0);
  const w35 = payRun(m(7_482_000), 0.1086), sal = payRun(m(9_640_000), 0.2183), w34 = payRun(m(6_918_400), 0.1067);
  const vat1 = m(9_812_440), vat4 = m(3_688_422);
  const cashAccounts = [
    { account: "Main operating", bank: "Barclays", balance: m(31_284_510) },
    { account: "Payroll", bank: "Barclays", balance: m(8_102_000) },
    { account: "VAT reserve", bank: "Starling", balance: m(6_890_000) },
    { account: "Card settlements", bank: "Modulr", balance: m(1_772_460) },
  ];
  const cashTotal = cashAccounts.reduce((a, c) => a + c.balance, 0);
  const bill = (id: string, supplier: string, number: string, siteId: string, category: string, date: string, due: string, net: number, vatRate: number, status: "pending" | "approved", flags: string[], level: string) => {
    const n = m(net), vat = Math.round(n * vatRate);
    return { id, supplier, number, siteId, category, date, due, net: n, vat, total: n + vat, status, flags, level };
  };

  return {
    org: { id: o.id, name: o.name, yearEnd: o.yearEnd, sites: S.map(({ id, name, area, opened }) => ({ id, name, area, opened })), team: o.team },

    performance: {
      source: src("insights"), weekEnding: WEEKS[11], trend, bySite, sites: sitesWeek,
      pl: [
        { line: "Turnover", actual: T.sales, budget: T.budget, kind: "income" },
        { line: "Cost of sales", actual: cos, budget: bCos, kind: "cost" },
        { line: "Gross profit", actual: T.sales - cos, budget: T.budget - bCos, kind: "total" },
        { line: "Labour", actual: labour, budget: bLab, kind: "cost" },
        { line: "Controllable costs", actual: control, budget: bCon, kind: "cost" },
        { line: "Non-controllable costs", actual: nonControl, budget: bNon, kind: "cost" },
        { line: "EBITDA", actual: T.sales - cos - labour - control - nonControl, budget: T.budget - bCos - bLab - bCon - bNon, kind: "total" },
      ],
      commentary: [
        `Sales ran ahead of budget at ${ahead === S.length ? "every site" : `${ahead} of ${S.length} sites`} as the Christmas party season started a week earlier than last year.`,
        `${worstLab.name} is still the drag on labour: ${worstLab.lab.toFixed(1)}% against a 29.5% target. The rota was built for the summer and has not come down with covers.`,
        `Gross margin held at ${gpAvg.toFixed(1)}% despite the dairy price rise on 16 Nov. The wet margin carried it.`,
      ],
    },

    payroll: {
      source: src("teampay"),
      runs: [
        { id: "pr-w35", label: "Week 35", frequency: "Weekly", periodStart: "2026-11-23", periodEnd: "2026-11-29", payDate: "2026-12-04", approveBy: "2026-12-02T12:00:00Z", status: "pending", employees: people - 24, ...w35,
          changes: [
            { label: `${headcount.reduce((a, h) => a + h.starters, 0)} starters`, detail: `Across ${headcount.filter((h) => h.starters).map((h) => S.find((s) => s.id === h.siteId)!.name).join(", ")}` },
            { label: `${headcount.reduce((a, h) => a + h.leavers, 0)} leavers`, detail: "Final pay includes accrued holiday" },
            { label: "Overtime up 18%", detail: `Christmas party bookings at ${s0.name}` },
            { label: "1 tax code change", detail: "HMRC notice received 25 Nov" },
          ] },
        { id: "pr-nov", label: "November salaried", frequency: "Monthly", periodStart: "2026-11-01", periodEnd: "2026-11-30", payDate: "2026-11-27", approveBy: null, status: "paid", employees: 24, ...sal, changes: [] },
        { id: "pr-w34", label: "Week 34", frequency: "Weekly", periodStart: "2026-11-16", periodEnd: "2026-11-22", payDate: "2026-11-27", approveBy: null, status: "paid", employees: people - 27, ...w34, changes: [] },
      ],
      tronc: [
        { id: "tr-nov", period: "November 2026", status: "draft", pot: m(2_864_400), points: Math.round(people * 9.9), perPoint: Math.round(m(2_864_400) / Math.round(people * 9.9)), members: people - 15 },
        { id: "tr-oct", period: "October 2026", status: "exported", pot: m(2_511_850), points: Math.round(people * 9.7), perPoint: Math.round(m(2_511_850) / Math.round(people * 9.7)), members: people - 18 },
      ],
      headcount,
      leaveRequests: [
        { name: "Tom Ridley", site: s0.name, dates: "21 to 23 Dec", days: 3 },
        { name: "Grace Ahmed", site: s2.name, dates: "2 to 4 Jan", days: 3 },
        { name: "Nikos Petrou", site: s3.name, dates: "14 Dec", days: 1 },
      ],
    },

    bills: {
      source: src("autoap"),
      items: [
        bill("b1", sup.food[0], "CF-20931", s0.id, "Food", "2026-11-26", "2026-12-10", 284_660, 0, "pending", [], "Level 1, general manager"),
        bill("b2", sup.drink, "CVW-77812", s1.id, "Drink", "2026-11-25", "2026-12-09", 612_450, 0.2, "pending", ["Over £5,000: needs a second approver"], "Level 2, finance director"),
        bill("b3", sup.food[1], "GMP-11402", s2.id, "Food", "2026-11-27", "2026-12-04", 148_235, 0, "pending", [], "Level 1, general manager"),
        bill("b4", sup.dairy, "ND-5521", s3.id, "Food", "2026-11-27", "2026-12-11", 96_310, 0, "pending", ["Price up 9% on the last three bills"], "Level 1, general manager"),
        bill("b5", sup.repairs, "KKR-0442", s0.id, "Repairs", "2026-11-24", "2026-12-24", 186_000, 0.2, "pending", ["New bank details: confirmed by phone 25 Nov"], "Level 1, general manager"),
        bill("b6", sup.utilities, "BWU-9930118", s2.id, "Utilities", "2026-11-23", "2026-12-07", 352_118, 0.05, "pending", [], "Level 2, finance director"),
        bill("b7", sup.laundry, "LLL-3381", s1.id, "Laundry", "2026-11-26", "2026-12-26", 64_820, 0.2, "pending", [], "Level 1, general manager"),
        bill("b8", sup.coffee, "CCR-2207", s3.id, "Drink", "2026-11-25", "2026-12-09", 41_500, 0, "pending", ["Possible duplicate of CCR-2206"], "Level 1, general manager"),
        bill("b9", sup.food[1], "GMP-11376", s0.id, "Food", "2026-11-20", "2026-12-04", 171_904, 0, "approved", [], "Approved by the general manager"),
        bill("b10", sup.drink, "CVW-77790", s0.id, "Drink", "2026-11-18", "2026-12-02", 540_200, 0.2, "approved", [], "Approved by the finance director"),
      ],
      nextPaymentRun: { date: "2026-12-03", bills: 31, total: m(4_872_644) },
      capturedThisWeek: Math.round(212 * scale), autoApproved: Math.round(141 * scale), medianHoursToApprove: 6.5,
      topSuppliers: [
        { name: sup.drink, spend: m(3_812_400) }, { name: sup.food[0], spend: m(2_410_115) }, { name: sup.food[1], spend: m(1_986_330) },
        { name: sup.dairy, spend: m(902_118) }, { name: sup.utilities, spend: m(741_870) },
      ],
    },

    books: {
      source: src("signal"),
      lockedThrough: "2026-10-31",
      close: {
        period: "November 2026", day: 0, of: 3, startsOn: "2026-12-01", lastPackDay: 3,
        steps: [
          { label: "Bank feeds reconciled to 29 Nov", owner: "Signal agents", state: "done" },
          { label: "Supplier bills captured and coded", owner: "Autonomous AP", state: "doing", note: "8 waiting for approval" },
          { label: "Week 35 payroll approved and posted", owner: "You, then TeamPay", state: "waiting", note: "Approve by Wednesday 12:00" },
          { label: "Tronc distribution approved", owner: "You", state: "waiting" },
          { label: `Stock counts loaded for all ${S.length === 4 ? "four" : S.length === 5 ? "five" : S.length} sites`, owner: "Site managers", state: "todo", note: "Count on Monday 30 Nov after close of trade" },
          { label: "Accruals, prepayments and depreciation", owner: ma.name, state: "todo" },
          { label: "Management pack reviewed and issued", owner: lead.name, state: "todo" },
        ],
      },
      cash: cashAccounts,
      cashTrend: Array.from({ length: 13 }, (_, i) => {
        const d = new Date(Date.UTC(2026, 8, 7 + i * 7));
        const wave = [0, 2.1, -1.6, 3.2, 1.4, -2.8, 0.6, 2.4, -0.9, 3.6, 1.9, 4.4, 5.2][i];
        return { date: d.toISOString().slice(0, 10), balance: i === 12 ? cashTotal : Math.round(cashTotal * 0.887 * (1 + wave / 100) + i * m(260_000)) };
      }),
      debtors: [
        { name: "Corporate events (Halden Partners)", total: m(1_284_000), overdue: 0 },
        { name: `${s0.name} private hire deposits`, total: m(486_000), overdue: m(120_000) },
        { name: "Delivery platforms", total: m(912_440), overdue: 0 },
      ],
      queries: [
        { id: "q1", question: `£1,240.00 card payment to 'AMZN Mktp' at ${s3.name} on 19 Nov. What was it for, and which site?`, amount: 124_000, asked: "2026-11-27" },
        { id: "q2", question: `Cash deposit of £3,600.00 at ${s1.name} on 21 Nov is £214.50 short of the till Z read. Was there a float change?`, amount: 21_450, asked: "2026-11-26" },
      ],
    },

    tax: {
      source: src("signal"),
      deadlines: [
        { id: "d1", kind: "VAT", label: "VAT return, Aug to Oct 2026", due: "2026-12-07", amount: vat1 - vat4, state: "ready_to_sign", owner: tax.name },
        { id: "d2", kind: "PAYE", label: "PAYE and NI, month 8", due: "2026-12-22", amount: m(6_811_230), state: "prepared", owner: payLead.name },
        { id: "d3", kind: "Pension", label: "Pension contributions, November", due: "2026-12-19", amount: m(1_318_660), state: "prepared", owner: payLead.name },
        { id: "d4", kind: "Corporation tax", label: "Corporation tax instalment, quarter 3", due: "2027-01-14", amount: m(4_200_000), state: "in_progress", owner: tax.name },
        { id: "d5", kind: "Companies House", label: "Confirmation statement", due: "2027-01-20", amount: null, state: "in_progress", owner: lead.name },
        { id: "d6", kind: "VAT", label: "VAT return, May to Jul 2026", due: "2026-09-07", amount: m(5_480_112), state: "paid", owner: tax.name },
      ],
      vat: {
        id: "vat-q3", period: "1 Aug to 31 Oct 2026", due: "2026-12-07", state: "ready_to_sign",
        boxes: [
          { box: 1, label: "VAT due on sales", value: vat1 },
          { box: 2, label: "VAT due on EU acquisitions", value: 0 },
          { box: 3, label: "Total VAT due", value: vat1 },
          { box: 4, label: "VAT reclaimed on purchases", value: vat4 },
          { box: 5, label: "Net VAT to pay", value: vat1 - vat4 },
          { box: 6, label: "Total sales, ex VAT", value: m(64_210_800) },
          { box: 7, label: "Total purchases, ex VAT", value: m(27_940_600) },
          { box: 8, label: "Supplies to EU, ex VAT", value: 0 },
          { box: 9, label: "Acquisitions from EU, ex VAT", value: 0 },
        ],
      },
    },

    documents: [
      { id: "doc1", title: "Management accounts, October 2026", kind: "Management pack", date: "2026-11-04", size: "2.4 MB", from: lead.name, product: "insights" },
      { id: "doc2", title: "VAT return, Aug to Oct 2026", kind: "Tax return", date: "2026-11-27", size: "184 KB", from: tax.name, product: "signal", needsSignature: true },
      { id: "doc3", title: "Week 35 payroll summary", kind: "Payroll", date: "2026-11-30", size: "96 KB", from: "TeamPay", product: "teampay" },
      { id: "doc4", title: "P32 employer payment record, month 7", kind: "Payroll", date: "2026-11-06", size: "71 KB", from: payLead.name, product: "teampay" },
      { id: "doc5", title: "Board pack, quarter 2", kind: "Board pack", date: "2026-10-21", size: "5.1 MB", from: lead.name, product: "insights" },
      { id: "doc6", title: "Engagement letter 2026 to 2027", kind: "Engagement", date: "2026-04-02", size: "310 KB", from: "Williams, Stanley & Co", product: "wsop" },
      { id: "doc7", title: "Tronc scheme rules, version 4", kind: "Tronc", date: "2026-07-15", size: "222 KB", from: payLead.name, product: "teampay" },
    ],

    threads: [
      { id: "t1", subject: `${worstLab.name} labour: options before the January rota`, status: "waiting_on_you", messages: [
        { from: lead.name, side: "WS", at: "2026-11-27T16:10:00Z", text: `${worstLab.name} has run above ${Math.floor(worstLab.lab)}% labour for five weeks. We modelled three rota options against December covers; the middle one saves about ${"£" + Math.round(m(210_000) / 100).toLocaleString("en-GB")} a week without cutting a service. Can we take 20 minutes on Thursday to agree one?` },
      ] },
      { id: "t2", subject: `Dairy price rise from ${sup.dairy}`, status: "open", messages: [
        { from: "Finance director", side: "CLIENT", at: "2026-11-25T09:02:00Z", text: `Are we seeing the ${sup.dairy} increase across all sites or just ${s3.name}?` },
        { from: ma.name, side: "WS", at: "2026-11-25T11:40:00Z", text: "All sites from 16 Nov, average 9.1% across milk, cream and butter. It costs about £640 a week at current volumes. Two alternative suppliers quote within 2% of the old price; details in the attached comparison." },
      ] },
      { id: "t3", subject: "October pack: questions answered", status: "resolved", messages: [
        { from: "Owner", side: "CLIENT", at: "2026-11-05T08:15:00Z", text: `Thanks for the pack. Why did ${s1.name}'s controllable costs jump?` },
        { from: lead.name, side: "WS", at: "2026-11-05T10:30:00Z", text: "A one-off £4,800 deep clean of the extraction system, required by the insurer. Excluding it, controllables were 0.3 points under budget." },
      ] },
    ],
  };
}

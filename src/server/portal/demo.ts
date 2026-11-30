import "server-only";
import type { Portal, WeekPoint } from "./types";

// Demonstration figures for Harbour & Vine Group, the client the deal room also uses
// for its demo. Deterministic, so a screenshot today matches one tomorrow. Shown
// with a "Demonstration figures" label wherever a product connector is not live.

const AS_AT = "2026-11-30T07:00:00Z";
const src = (product: Portal["performance"]["source"]["product"]) => ({ product, live: false, asAt: AS_AT });

const SITES = [
  { id: "sho", name: "Shoreditch", area: "London", opened: "2019-04-12", base: 5_420_000, gp: 71.8, lab: 28.9 },
  { id: "bor", name: "Borough", area: "London", opened: "2021-09-03", base: 4_610_000, gp: 70.4, lab: 30.6 },
  { id: "bri", name: "Brighton", area: "Sussex", opened: "2022-06-17", base: 4_180_000, gp: 72.1, lab: 29.2 },
  { id: "bat", name: "Bath", area: "Somerset", opened: "2025-03-21", base: 3_340_000, gp: 69.6, lab: 31.8 },
];

// Twelve Sundays ending 29 Nov 2026.
const WEEKS = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 29 - (11 - i) * 7));
  return d.toISOString().slice(0, 10);
});

// A smooth, repeatable wobble: autumn softening into the Christmas build.
const SHAPE = [1.02, 0.99, 0.97, 1.0, 0.96, 0.95, 0.98, 0.97, 1.01, 1.04, 1.06, 1.1];
const NOISE = [0.6, -1.1, 0.8, -0.4, 1.3, -0.9, 0.2, 1.1, -0.6, 0.9, -0.3, 1.4];

function series(base: number, k: number): WeekPoint[] {
  return WEEKS.map((weekEnding, i) => {
    const sales = Math.round(base * SHAPE[i] * (1 + (NOISE[(i + k) % 12] / 100) * 2.2));
    const budget = Math.round(base * (0.97 + i * 0.006));
    const lastYear = Math.round(base * SHAPE[i] * (0.9 + ((k + i) % 4) * 0.012));
    return { weekEnding, sales, budget, lastYear };
  });
}

const bySite = Object.fromEntries(SITES.map((s, k) => [s.id, series(s.base, k * 3)]));
const trend: WeekPoint[] = WEEKS.map((weekEnding, i) => ({
  weekEnding,
  sales: SITES.reduce((a, s) => a + bySite[s.id][i].sales, 0),
  budget: SITES.reduce((a, s) => a + bySite[s.id][i].budget, 0),
  lastYear: SITES.reduce((a, s) => a + bySite[s.id][i].lastYear, 0),
}));

const last = (id: string) => bySite[id][11];
const sitesWeek = SITES.map((s, k) => {
  const w = last(s.id);
  const covers = Math.round(w.sales / (2_780 + k * 140));
  return {
    siteId: s.id, sales: w.sales, budget: w.budget, lastYear: w.lastYear,
    gpPct: s.gp, labourPct: s.lab, primeCostPct: +(100 - s.gp + s.lab).toFixed(1),
    covers, spendPerHead: Math.round(w.sales / covers),
  };
});

const T = trend[11];
const cos = Math.round(T.sales * 0.288);
const labour = Math.round(T.sales * 0.298);
const control = Math.round(T.sales * 0.142);
const nonControl = Math.round(T.sales * 0.118);
const ebitda = T.sales - cos - labour - control - nonControl;
const bCos = Math.round(T.budget * 0.29), bLab = Math.round(T.budget * 0.295), bCon = Math.round(T.budget * 0.14), bNon = Math.round(T.budget * 0.12);
const bE = T.budget - bCos - bLab - bCon - bNon;

export const demoPortal: Portal = {
  org: {
    id: "hvg",
    name: "Harbour & Vine Group",
    yearEnd: "31 March",
    sites: SITES.map(({ id, name, area, opened }) => ({ id, name, area, opened })),
    team: [
      { name: "Sophie Bennett", role: "Client director", email: "s.bennett@williamsstanley.co", initials: "SB" },
      { name: "James Cole", role: "Payroll lead", email: "j.cole@williamsstanley.co", initials: "JC" },
      { name: "Amira Haddad", role: "Tax manager", email: "a.haddad@williamsstanley.co", initials: "AH" },
      { name: "Leo Grant", role: "Management accountant", email: "l.grant@williamsstanley.co", initials: "LG" },
    ],
  },

  performance: {
    source: src("insights"),
    weekEnding: WEEKS[11],
    trend,
    bySite,
    sites: sitesWeek,
    pl: [
      { line: "Turnover", actual: T.sales, budget: T.budget, kind: "income" },
      { line: "Cost of sales", actual: cos, budget: bCos, kind: "cost" },
      { line: "Gross profit", actual: T.sales - cos, budget: T.budget - bCos, kind: "total" },
      { line: "Labour", actual: labour, budget: bLab, kind: "cost" },
      { line: "Controllable costs", actual: control, budget: bCon, kind: "cost" },
      { line: "Non-controllable costs", actual: nonControl, budget: bNon, kind: "cost" },
      { line: "EBITDA", actual: ebitda, budget: bE, kind: "total" },
    ],
    commentary: [
      "Sales ran ahead of budget at every site as the Christmas party season started a week earlier than last year.",
      "Bath is still the drag on labour: 31.8% against a 29.5% target. Two full-time chefs are covering a rota built for the summer.",
      "Gross margin held at 71.2% despite the dairy price rise on 16 Nov. The wet margin carried it.",
    ],
  },

  payroll: {
    source: src("teampay"),
    runs: [
      {
        id: "pr-w35", label: "Week 35", frequency: "Weekly", periodStart: "2026-11-23", periodEnd: "2026-11-29",
        payDate: "2026-12-04", approveBy: "2026-12-02T12:00:00Z", status: "pending", employees: 186,
        gross: 7_482_016, tax: 812_440, ni: 503_118, pension: 224_460, net: 5_941_998, employerCost: 8_431_902,
        changes: [
          { label: "4 starters", detail: "Two at Bath, one each at Borough and Brighton" },
          { label: "2 leavers", detail: "Final pay includes accrued holiday" },
          { label: "Overtime up 18%", detail: "Christmas party bookings at Shoreditch" },
          { label: "1 tax code change", detail: "HMRC notice received 25 Nov" },
        ],
      },
      {
        id: "pr-nov", label: "November salaried", frequency: "Monthly", periodStart: "2026-11-01", periodEnd: "2026-11-30",
        payDate: "2026-11-27", approveBy: null, status: "paid", employees: 24,
        gross: 9_640_000, tax: 2_104_812, ni: 1_118_644, pension: 289_200, net: 6_127_344, employerCost: 11_067_380,
        changes: [],
      },
      {
        id: "pr-w34", label: "Week 34", frequency: "Weekly", periodStart: "2026-11-16", periodEnd: "2026-11-22",
        payDate: "2026-11-27", approveBy: null, status: "paid", employees: 183,
        gross: 6_918_440, tax: 738_104, ni: 455_921, pension: 207_553, net: 5_516_862, employerCost: 7_796_310,
        changes: [],
      },
    ],
    tronc: [
      { id: "tr-nov", period: "November 2026", status: "draft", pot: 2_864_400, points: 1_842, perPoint: 1_555, members: 171 },
      { id: "tr-oct", period: "October 2026", status: "exported", pot: 2_511_850, points: 1_806, perPoint: 1_391, members: 168 },
    ],
    headcount: [
      { siteId: "sho", employees: 58, starters: 1, leavers: 1 },
      { siteId: "bor", employees: 49, starters: 1, leavers: 0 },
      { siteId: "bri", employees: 46, starters: 1, leavers: 1 },
      { siteId: "bat", employees: 33, starters: 2, leavers: 0 },
    ],
    leaveRequests: [
      { name: "Tom Ridley", site: "Shoreditch", dates: "21 to 23 Dec", days: 3 },
      { name: "Grace Ahmed", site: "Brighton", dates: "2 to 4 Jan", days: 3 },
      { name: "Nikos Petrou", site: "Bath", dates: "14 Dec", days: 1 },
    ],
  },

  bills: {
    source: src("autoap"),
    items: [
      { id: "b1", supplier: "Coastline Fish Co", number: "CF-20931", siteId: "sho", category: "Food", date: "2026-11-26", due: "2026-12-10", net: 284_660, vat: 0, total: 284_660, status: "pending", flags: [], level: "Level 1, general manager" },
      { id: "b2", supplier: "Cellar & Vine Wines", number: "CVW-77812", siteId: "bor", category: "Drink", date: "2026-11-25", due: "2026-12-09", net: 612_450, vat: 122_490, total: 734_940, status: "pending", flags: ["Over £5,000: needs a second approver"], level: "Level 2, finance director" },
      { id: "b3", supplier: "Greenmarket Produce", number: "GMP-11402", siteId: "bri", category: "Food", date: "2026-11-27", due: "2026-12-04", net: 148_235, vat: 0, total: 148_235, status: "pending", flags: [], level: "Level 1, general manager" },
      { id: "b4", supplier: "Northfield Dairy", number: "ND-5521", siteId: "bat", category: "Food", date: "2026-11-27", due: "2026-12-11", net: 96_310, vat: 0, total: 96_310, status: "pending", flags: ["Price up 9% on the last three bills"], level: "Level 1, general manager" },
      { id: "b5", supplier: "Kitchen Kit Repairs", number: "KKR-0442", siteId: "sho", category: "Repairs", date: "2026-11-24", due: "2026-12-24", net: 186_000, vat: 37_200, total: 223_200, status: "pending", flags: ["New bank details: confirmed by phone 25 Nov"], level: "Level 1, general manager" },
      { id: "b6", supplier: "Brightwater Utilities", number: "BWU-9930118", siteId: "bri", category: "Utilities", date: "2026-11-23", due: "2026-12-07", net: 352_118, vat: 17_606, total: 369_724, status: "pending", flags: [], level: "Level 2, finance director" },
      { id: "b7", supplier: "Linen Line Laundry", number: "LLL-3381", siteId: "bor", category: "Laundry", date: "2026-11-26", due: "2026-12-26", net: 64_820, vat: 12_964, total: 77_784, status: "pending", flags: [], level: "Level 1, general manager" },
      { id: "b8", supplier: "Copperpot Coffee Roasters", number: "CCR-2207", siteId: "bat", category: "Drink", date: "2026-11-25", due: "2026-12-09", net: 41_500, vat: 0, total: 41_500, status: "pending", flags: ["Possible duplicate of CCR-2206"], level: "Level 1, general manager" },
      { id: "b9", supplier: "Greenmarket Produce", number: "GMP-11376", siteId: "sho", category: "Food", date: "2026-11-20", due: "2026-12-04", net: 171_904, vat: 0, total: 171_904, status: "approved", flags: [], level: "Approved by Priya Shah" },
      { id: "b10", supplier: "Cellar & Vine Wines", number: "CVW-77790", siteId: "sho", category: "Drink", date: "2026-11-18", due: "2026-12-02", net: 540_200, vat: 108_040, total: 648_240, status: "approved", flags: [], level: "Approved by Daniel Okafor" },
    ],
    nextPaymentRun: { date: "2026-12-03", bills: 31, total: 4_872_644 },
    capturedThisWeek: 212, autoApproved: 141, medianHoursToApprove: 6.5,
    topSuppliers: [
      { name: "Cellar & Vine Wines", spend: 3_812_400 },
      { name: "Coastline Fish Co", spend: 2_410_115 },
      { name: "Greenmarket Produce", spend: 1_986_330 },
      { name: "Northfield Dairy", spend: 902_118 },
      { name: "Brightwater Utilities", spend: 741_870 },
    ],
  },

  books: {
    source: src("signal"),
    lockedThrough: "2026-10-31",
    close: {
      period: "November 2026", day: 0, of: 3, startsOn: "2026-12-01", lastPackDay: 3,
      steps: [
        { label: "Bank feeds reconciled to 29 Nov", owner: "Signal agents", state: "done" },
        { label: "Supplier bills captured and coded", owner: "Autonomous AP", state: "doing", note: "8 waiting for your approval" },
        { label: "Week 35 payroll approved and posted", owner: "You, then TeamPay", state: "waiting", note: "Approve by Wednesday 12:00" },
        { label: "Tronc distribution approved", owner: "You", state: "waiting" },
        { label: "Stock counts loaded for all four sites", owner: "Site managers", state: "todo", note: "Count on Monday 30 Nov after close of trade" },
        { label: "Accruals, prepayments and depreciation", owner: "Leo Grant", state: "todo" },
        { label: "Management pack reviewed and issued", owner: "Sophie Bennett", state: "todo" },
      ],
    },
    cash: [
      { account: "Main operating", bank: "Barclays", balance: 31_284_510 },
      { account: "Payroll", bank: "Barclays", balance: 8_102_000 },
      { account: "VAT reserve", bank: "Starling", balance: 6_890_000 },
      { account: "Card settlements", bank: "Modulr", balance: 1_772_460 },
    ],
    cashTrend: Array.from({ length: 13 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 8, 7 + i * 7));
      const wave = [0, 2.1, -1.6, 3.2, 1.4, -2.8, 0.6, 2.4, -0.9, 3.6, 1.9, 4.4, 5.2][i];
      // Ends on today's total across the four accounts below.
      return { date: d.toISOString().slice(0, 10), balance: i === 12 ? 48_048_970 : Math.round(42_600_000 * (1 + wave / 100) + i * 260_000) };
    }),
    debtors: [
      { name: "Corporate events (Halden Partners)", total: 1_284_000, overdue: 0 },
      { name: "Shoreditch private hire deposits", total: 486_000, overdue: 120_000 },
      { name: "Delivery platforms", total: 912_440, overdue: 0 },
    ],
    queries: [
      { id: "q1", question: "£1,240.00 card payment to 'AMZN Mktp' at Bath on 19 Nov. What was it for, and which site?", amount: 124_000, asked: "2026-11-27" },
      { id: "q2", question: "Cash deposit of £3,600.00 at Borough on 21 Nov is £214.50 short of the till Z read. Was there a float change?", amount: 21_450, asked: "2026-11-26" },
    ],
  },

  tax: {
    source: src("signal"),
    deadlines: [
      { id: "d1", kind: "VAT", label: "VAT return, Aug to Oct 2026", due: "2026-12-07", amount: 6_124_018, state: "ready_to_sign", owner: "Amira Haddad" },
      { id: "d2", kind: "PAYE", label: "PAYE and NI, month 8", due: "2026-12-22", amount: 6_811_230, state: "prepared", owner: "James Cole" },
      { id: "d3", kind: "Pension", label: "Pension contributions, November", due: "2026-12-19", amount: 1_318_660, state: "prepared", owner: "James Cole" },
      { id: "d4", kind: "Corporation tax", label: "Corporation tax instalment, quarter 3", due: "2027-01-14", amount: 4_200_000, state: "in_progress", owner: "Amira Haddad" },
      { id: "d5", kind: "Companies House", label: "Confirmation statement", due: "2027-01-20", amount: null, state: "in_progress", owner: "Sophie Bennett" },
      { id: "d6", kind: "VAT", label: "VAT return, May to Jul 2026", due: "2026-09-07", amount: 5_480_112, state: "paid", owner: "Amira Haddad" },
    ],
    vat: {
      id: "vat-q3", period: "1 Aug to 31 Oct 2026", due: "2026-12-07", state: "ready_to_sign",
      boxes: [
        { box: 1, label: "VAT due on sales", value: 9_812_440 },
        { box: 2, label: "VAT due on EU acquisitions", value: 0 },
        { box: 3, label: "Total VAT due", value: 9_812_440 },
        { box: 4, label: "VAT reclaimed on purchases", value: 3_688_422 },
        { box: 5, label: "Net VAT to pay", value: 6_124_018 },
        { box: 6, label: "Total sales, ex VAT", value: 64_210_800 },
        { box: 7, label: "Total purchases, ex VAT", value: 27_940_600 },
        { box: 8, label: "Supplies to EU, ex VAT", value: 0 },
        { box: 9, label: "Acquisitions from EU, ex VAT", value: 0 },
      ],
    },
  },

  documents: [
    { id: "doc1", title: "Management accounts, October 2026", kind: "Management pack", date: "2026-11-04", size: "2.4 MB", from: "Sophie Bennett", product: "insights" },
    { id: "doc2", title: "VAT return, Aug to Oct 2026", kind: "Tax return", date: "2026-11-27", size: "184 KB", from: "Amira Haddad", product: "signal", needsSignature: true },
    { id: "doc3", title: "Week 35 payroll summary", kind: "Payroll", date: "2026-11-30", size: "96 KB", from: "TeamPay", product: "teampay" },
    { id: "doc4", title: "P32 employer payment record, month 7", kind: "Payroll", date: "2026-11-06", size: "71 KB", from: "James Cole", product: "teampay" },
    { id: "doc5", title: "Board pack, quarter 2", kind: "Board pack", date: "2026-10-21", size: "5.1 MB", from: "Sophie Bennett", product: "insights" },
    { id: "doc6", title: "Engagement letter 2026 to 2027", kind: "Engagement", date: "2026-04-02", size: "310 KB", from: "Williams, Stanley & Co", product: "wsop" },
    { id: "doc7", title: "Tronc scheme rules, version 4", kind: "Tronc", date: "2026-07-15", size: "222 KB", from: "James Cole", product: "teampay" },
  ],

  threads: [
    {
      id: "t1", subject: "Bath labour: options before the January rota", status: "waiting_on_you",
      messages: [
        { from: "Sophie Bennett", side: "WS", at: "2026-11-27T16:10:00Z", text: "Bath has run above 31% labour for five weeks. We modelled three rota options against December covers; the middle one saves about £2,100 a week without cutting a service. Can we take 20 minutes on Thursday to agree one?" },
      ],
    },
    {
      id: "t2", subject: "Dairy price rise from Northfield", status: "open",
      messages: [
        { from: "Daniel Okafor", side: "CLIENT", at: "2026-11-25T09:02:00Z", text: "Are we seeing the Northfield increase across all sites or just Bath?" },
        { from: "Leo Grant", side: "WS", at: "2026-11-25T11:40:00Z", text: "All four sites from 16 Nov, average 9.1% across milk, cream and butter. It costs about £640 a week at current volumes. Two alternative suppliers quote within 2% of the old price; details in the attached comparison." },
      ],
    },
    {
      id: "t3", subject: "October pack: questions answered", status: "resolved",
      messages: [
        { from: "Olivia Marsh", side: "CLIENT", at: "2026-11-05T08:15:00Z", text: "Thanks for the pack. Why did Borough's controllable costs jump?" },
        { from: "Sophie Bennett", side: "WS", at: "2026-11-05T10:30:00Z", text: "A one-off £4,800 deep clean of the extraction system, required by the insurer. Excluding it, controllables were 0.3 points under budget." },
      ],
    },
  ],
};

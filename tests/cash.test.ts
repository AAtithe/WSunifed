import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

const { buildDemo } = await import("@/server/portal/demo");
const { orgSpec } = await import("@/server/orgs");
const { forecast, inputsFromPortal, parseLevers, weekOf, NO_LEVERS } = await import("@/server/features/cash-engine");
const { mapCashOutlook, mapFeeds } = await import("@/server/connectors/cashflow");

const portal = buildDemo(orgSpec("hvg")!);
const inputs = inputsFromPortal(portal);
const FLOOR = 15_000_000;

describe("the cash forecast", () => {
  const f = forecast(inputs, FLOOR);
  it("runs 13 weeks from Monday 30 Nov, each starting where the last ended", () => {
    expect(f.weeks).toHaveLength(13);
    expect(f.weeks[0].start).toBe("2026-11-30");
    expect(f.weeks[12].end).toBe("2027-02-28");
    expect(f.weeks[0].opening).toBe(portal.books.cash.reduce((a, c) => a + c.balance, 0));
    for (let i = 1; i < 13; i++) expect(f.weeks[i].opening).toBe(f.weeks[i - 1].closing);
  });
  it("adds up to the penny: every week, and the 13 weeks together", () => {
    for (const w of f.weeks) {
      expect(w.closing).toBe(w.opening + w.totalIn - w.totalOut);
      expect([...w.ins, ...w.outs].reduce((a, l) => a + l.amount, 0)).toBe(w.totalIn - w.totalOut);
      expect(Object.values(w.byCategory).reduce((a, v) => a + (v ?? 0), 0)).toBe(w.totalIn - w.totalOut);
      for (const l of [...w.ins, ...w.outs]) expect(Number.isInteger(l.amount)).toBe(true);
    }
    expect(f.closing).toBe(f.opening + f.totalIn - f.totalOut);
  });
  it("finds the low week and names its three biggest payments", () => {
    const low = f.weeks.reduce((a, w) => (w.closing < a.closing ? w : a));
    expect(f.low.n).toBe(low.n);
    expect(f.low.causes.length).toBeLessThanOrEqual(3);
    const sorted = [...f.low.causes].map((c) => c.amount);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
  });
  it("pays the VAT, PAYE and the quarter's rent in the weeks they fall due", () => {
    const wk = (d: string) => f.weeks[weekOf("2026-11-30", 13, d)];
    expect(wk("2026-12-07").byCategory.VAT).toBe(-(portal.tax.vat.boxes[4].value));
    expect(wk("2026-12-22").byCategory["PAYE and NI"]).toBeLessThan(0);
    expect(wk("2026-12-25").byCategory.Rent).toBeLessThan(0);
  });
  it("never counts a supplier bill twice", () => {
    for (let i = 0; i < 13; i++) {
      const w = f.weeks[i];
      const bills = -(w.byCategory["Supplier bills"] ?? 0), expected = -(w.byCategory["Expected supplier spend"] ?? 0);
      expect(bills + expected).toBe(Math.max(bills, inputs.expectedSupplierWeekly[i]));
    }
  });
});

describe("what if", () => {
  const base = forecast(inputs, FLOOR);
  it("a one-off payment lowers every week from then by exactly that much", () => {
    const g = forecast(inputs, FLOOR, { ...NO_LEVERS, extraSpend: 4_000_000, extraWeek: 5 });
    expect(g.weeks[3].closing).toBe(base.weeks[3].closing);
    for (let i = 4; i < 13; i++) expect(g.weeks[i].closing).toBe(base.weeks[i].closing - 4_000_000);
  });
  it("lower sales lower the cash", () => {
    expect(forecast(inputs, FLOOR, { ...NO_LEVERS, salesChangePct: -10 }).closing).toBeLessThan(base.closing);
  });
  it("paying bills later moves them, and nothing else", () => {
    const g = forecast(inputs, FLOOR, { ...NO_LEVERS, delayBillsDays: 14 });
    const billsBy = (x: typeof base, n: number) => -(x.weeks[n].byCategory["Supplier bills"] ?? 0);
    expect(billsBy(g, 0)).toBeLessThan(billsBy(base, 0) + 1);
    expect(g.weeks.reduce((a, w) => a + (w.byCategory.Payroll ?? 0), 0)).toBe(base.weeks.reduce((a, w) => a + (w.byCategory.Payroll ?? 0), 0));
  });
  it("reads levers safely from the address", () => {
    expect(parseLevers({ sales: "-90", delay: "400", extra: "£40,000.5", week: "20" })).toEqual({ salesChangePct: -50, delayBillsDays: 60, extraSpend: 4_000_050, extraWeek: 13 });
    expect(parseLevers({ extra: "1e9", sales: "abc" })).toMatchObject({ extraSpend: 0, salesChangePct: 0 });
  });
  it("puts an overdue date in week one and a date past the horizon nowhere", () => {
    expect(weekOf("2026-11-30", 13, "2026-11-01")).toBe(0);
    expect(weekOf("2026-11-30", 13, "2027-03-01")).toBe(-1);
  });
});

describe("a group with no figures yet", () => {
  it("still forecasts, and says what it left out", () => {
    const empty = { ...portal, performance: { ...portal.performance, trend: [] }, books: { ...portal.books, cash: [] } };
    const i = inputsFromPortal(empty);
    expect(i.notes.join(" ")).toMatch(/no sales trend/i);
    expect(forecast(i, FLOOR).weeks).toHaveLength(13);
  });
});

describe("the live seam", () => {
  it("maps Autonomous AP's cash outlook to bills and expected spend", () => {
    const m = mapCashOutlook({
      organisation_id: "o", as_of: "2026-11-30", overdue: "120.50", overdue_count: 1, undated: "0", undated_count: 0, usual_terms_days: 30, total: "5000",
      weeks: [{ week_start: "2026-11-30", bills: "1000.00", bill_count: 3, expected: "500.00", expected_count: 2, total: "1500.00" }, { week_start: "2026-12-07", bills: "0", bill_count: 0, expected: "2000", expected_count: 4, total: "2000" }],
    }, "2026-11-30", 13);
    expect(m.billsDue.map((b) => b.amount)).toEqual([-12_050, -100_000]);
    expect(m.expectedSupplierWeekly.slice(0, 2)).toEqual([150_000 + 12_050, 200_000]);
  });
  it("reads Signal's bank feed consents as Signal's feed health does", () => {
    const f = mapFeeds([
      { id: 1, provider: "gocardless", institution: "Starling", status: "linked", consent_expires: "2026-12-06T00:00:00Z" },
      { id: 2, provider: "gocardless", institution: "Lloyds", status: "expired", consent_expires: "2026-11-28" },
      { id: 3, provider: "gocardless", institution: "Barclays", status: "linked", consent_expires: "2027-03-01" },
    ], "2026-11-30");
    expect(f.map((x) => x.state)).toEqual(["expiring", "expired", "ok"]);
  });
});

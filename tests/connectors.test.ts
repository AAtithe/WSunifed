import { describe, expect, it } from "vitest";
import { toPence } from "@/server/connectors/http";
import { mapPayRun, mapTronc } from "@/server/connectors/teampay";
import { mapBill } from "@/server/connectors/autoap";
import { mapBooks, mapVat } from "@/server/connectors/signal";
import { mapSites, pctOf } from "@/server/connectors/insights";

// Payloads shaped as each product's own types declare them (see docs/integration.md).

describe("money from products", () => {
  it("turns pounds into pence without a float", () => {
    expect(toPence("74820.16")).toBe(7_482_016);
    expect(toPence(0.1 + 0.2)).toBe(30);
    expect(toPence("£1,240.5")).toBe(124_050);
    expect(toPence("-3.07")).toBe(-307);
    expect(() => toPence("twelve")).toThrow();
  });
});

describe("TeamPay", () => {
  it("maps a payroll and works out NI when the list leaves it out", () => {
    const r = mapPayRun({ payroll_id: 35, pay_period_name: "Week 35", pay_start_date: "2026-11-23", pay_end_date: "2026-11-29", effective_date: "2026-12-04T00:00:00", employee_count: 162, total_amount: "59419.98", total_gross_salary: "74820.16", total_tax_deduction: "8124.40", total_pension_deduction: "2244.60", status: "pending", approval_request_id: "ar-9" });
    expect(r).toMatchObject({ id: "35", payDate: "2026-12-04", status: "pending", net: 5_941_998, gross: 7_482_016, approvalRequestId: "ar-9", frequency: "Weekly" });
    expect(r.gross - r.tax - r.ni - r.pension).toBe(r.net);
  });
  it("maps a tronc distribution", () => {
    expect(mapTronc({ id: 7, periodLabel: "November 2026", status: "draft", totalPot: "28644.00", totalPoints: 1842, perPointValue: "15.55", lines: [{}, {}] })).toMatchObject({ pot: 2_864_400, perPoint: 1555, members: 2 });
  });
});

describe("Autonomous AP", () => {
  it("maps a bill and raises a bank mismatch as a flag", () => {
    const b = mapBill({ id: "inv-1", invoice_number: "CF-20931", supplier_name: "Coastline Fish Co", date: "2026-11-26", due_date: "2026-12-10", subtotal: "2846.60", tax_vat: "0", total_amount: "2846.60", status: "pending", bank_matches_supplier: false, metadata: { site_id: "sho" } });
    expect(b).toMatchObject({ total: 284_660, status: "pending", siteId: "sho" });
    expect(b.flags).toContain("Bank details differ from the supplier's record");
  });
});

describe("Signal", () => {
  it("takes each account's balance from its newest line, in minor units", () => {
    const bank = {
      accounts: [{ id: "a1", name: "Main", bank: "Barclays" }, { id: "a2", name: "New, no lines yet" }],
      lines: [{ account_id: "a1", date: "2026-11-27", balance: 31_000_000 }, { account_id: "a1", date: "2026-11-29", balance: 31_284_510 }],
    };
    expect(mapBooks({ entity: "HBR", through: "2026-10-31" }, bank)).toEqual({ lockedThrough: "2026-10-31", cash: [{ account: "Main", bank: "Barclays", balance: 31_284_510 }] });
  });
  it("maps the nine VAT boxes", () => {
    const v = mapVat({ id: "v1", period: "Q3", due: "2026-12-07", status: "prepared", boxes: { box1: 100, box3: 100, box4: 40, box5: 60 } });
    expect(v.boxes.map((b) => b.value)).toEqual([100, 0, 100, 40, 60, 0, 0, 0, 0]);
    expect(v.state).toBe("ready_to_sign");
  });
});

describe("WS Insights", () => {
  it("reads its percentage strings and site turnover", () => {
    expect(pctOf("29.8%")).toBe(29.8);
    expect(mapSites({ kpiMetrics: { labour: { actual: "29.8%" }, gp: { actual: "71.2%" } }, bySite: [{ site_id: "1", site_name: "Shoreditch", turnover: "61456.00", budget: 56000 }] })[0]).toMatchObject({ sales: 6_145_600, budget: 5_600_000, gpPct: 71.2 });
  });
});

import { describe, expect, it } from "vitest";
import { buildBudgets, fiscalYear } from "@/server/features/budgets-data";
import { mapOutturn } from "@/server/connectors/forecasting";
import { ORGS } from "@/server/orgs";

const hvg = ORGS.find((o) => o.id === "hvg")!, nti = ORGS.find((o) => o.id === "nti")!;

describe("the financial year", () => {
  it("follows each group's year end", () => {
    expect(fiscalYear(hvg)).toMatchObject({ start: "2026-04-01", end: "2027-03-31", label: "2026 to 2027" });
    expect(fiscalYear(nti)).toMatchObject({ start: "2026-01-01", end: "2026-12-31", label: "2026" });
  });
  it("counts as actual only the months the books are locked for", () => {
    expect(buildBudgets(hvg).monthsActual).toBe(7); // April to October
    expect(buildBudgets(nti).monthsActual).toBe(10); // January to October
  });
});

describe("budgets and outturn", () => {
  it.each([["hvg", hvg], ["nti", nti]])("%s: every line and total adds up", (_k, o) => {
    const b = buildBudgets(o);
    for (const m of b.months) for (const p of [m.budget, m.result]) {
      expect(p.gp).toBe(p.turnover - p.cos);
      expect(p.ebitda).toBe(p.gp - p.labour - p.control - p.noncontrol);
    }
    const t = b.lines.find((l) => l.key === "turnover")!;
    expect(b.sites.reduce((a, s) => a + s.outturn, 0)).toBe(t.outturn);
    expect(b.sites.reduce((a, s) => a + s.fyBudget, 0)).toBe(t.fyBudget);
    for (const l of b.lines) for (const k of ["ytdActual", "ytdBudget", "fyBudget", "outturn"] as const) expect(Number.isInteger(l[k])).toBe(true);
  });
  it("changes only the forecast months between cases", () => {
    const base = buildBudgets(hvg, "base"), cautious = buildBudgets(hvg, "cautious");
    base.months.forEach((m, i) => { if (m.actual) expect(cautious.months[i].result).toEqual(m.result); });
    const e = (b: typeof base) => b.lines.find((l) => l.key === "ebitda")!.outturn;
    expect(e(cautious)).toBeLessThan(e(base));
    expect(e(buildBudgets(hvg, "strong"))).toBeGreaterThan(e(base));
    expect(base.scenarios.map((s) => s.ebitda)).toEqual([e(base), e(cautious), e(buildBudgets(hvg, "strong"))]);
  });
});

describe("WS Insights outturn", () => {
  it("maps its lines and refuses one that does not add up", () => {
    expect(mapOutturn([{ header: "Turnover", ytd_amount: "100.10", rest_of_year_amount: "50.00", outturn_amount: "150.10", budget_amount: 160 }])[0]).toEqual({ line: "Turnover", ytd: 10_010, restOfYear: 5_000, outturn: 15_010, budget: 16_000 });
    expect(() => mapOutturn([{ header: "Turnover", ytd_amount: 1, rest_of_year_amount: 1, outturn_amount: 3, budget_amount: 0 }])).toThrow(/does not add up/);
  });
});

import { describe, expect, it } from "vitest";
import { ORGS } from "@/server/orgs";
import { buildPulse, PULSE_DAYS, pulseTotals } from "@/server/features/pulse-data";
import { mapDailyRows } from "@/server/connectors/dailydish";

describe("daily pulse", () => {
  it("covers the seven days to Sunday 29 November, Monday first", () => {
    expect(PULSE_DAYS[0]).toBe("2026-11-23");
    expect(PULSE_DAYS[6]).toBe("2026-11-29");
    expect(new Date(PULSE_DAYS[0] + "T12:00:00Z").getUTCDay()).toBe(1);
  });
  it("builds every site of both groups, the same on every run", () => {
    for (const o of ORGS) {
      const a = buildPulse(o, "t"), b = buildPulse(o, "t");
      expect(a).toEqual(b);
      expect(a.sites.map((s) => s.siteId)).toEqual(o.sites.map((s) => s.id));
      for (const s of a.sites) for (const d of s.days) {
        expect(Number.isInteger(d.sales) && Number.isInteger(d.budget) && Number.isInteger(d.spendPerHead)).toBe(true);
        expect(d.covers).toBeGreaterThan(0);
      }
    }
  });
  it("gives a site trading under 18 months no mystery diner score", () => {
    const nti = buildPulse(ORGS.find((o) => o.id === "nti")!, "t");
    expect(nti.sites.find((s) => s.siteId === "nwc")!.mysteryDiner).toBeNull();
  });
  it("adds the sites shown into the day totals", () => {
    const p = buildPulse(ORGS[0], "t");
    const t = pulseTotals(p);
    expect(t[6].sales).toBe(p.sites.reduce((a, s) => a + s.days[6].sales, 0));
  });
});

describe("WS Insights Daily Dish rows", () => {
  it("join budget, last week and last year by date and drop the total row", () => {
    const bg = [{ date: "2026-11-29", week_day: "Sunday", temp: 6, sales: "6542.10", budget: "6100.00", covers: 214, asph: "30.57" }, { date: "Total", sales: "6542.10" }];
    const lw = [{ date: "2026-11-29", sales: "6011.00" }];
    const ly = [{ date: "2026-11-29", sales: "5800.50" }];
    expect(mapDailyRows(bg, lw, ly)).toEqual([{ date: "2026-11-29", sales: 654_210, budget: 610_000, lastWeek: 601_100, lastYear: 580_050, covers: 214, spendPerHead: 3057, weather: { condition: "", tempC: 6 } }]);
  });
});

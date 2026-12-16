import { describe, expect, it } from "vitest";
import { ORGS } from "@/server/orgs";
import { adviseMenu, buildMenu, engineer, netOf } from "@/server/features/menu-data";
import { mapDiscount, mapDish } from "@/server/connectors/dishiq";

describe("menu engineering", () => {
  it("takes VAT off before working the margin", () => {
    expect(netOf(1200)).toBe(1000);
  });
  it("places dishes against the menu's own averages", () => {
    const e = engineer([
      { id: "a", name: "Star", category: "Mains", price: 2400, cost: 400, units: 100 },
      { id: "b", name: "Ploughhorse", category: "Mains", price: 1200, cost: 700, units: 100 },
      { id: "c", name: "Puzzle", category: "Mains", price: 2400, cost: 400, units: 5 },
      { id: "d", name: "Dog", category: "Mains", price: 1200, cost: 700, units: 5 },
    ]);
    expect(Object.fromEntries(e.dishes.map((d) => [d.name, d.quadrant]))).toEqual({ Star: "star", Ploughhorse: "ploughhorse", Puzzle: "puzzle", Dog: "dog" });
    expect(e.popularityLine).toBeCloseTo(0.175);
  });
  it("gives pubs a pub menu and keeps to the sites asked for", () => {
    const nti = ORGS.find((o) => o.id === "nti")!;
    const m = buildMenu(nti, ["hgt"], "t", "hgt");
    expect(m.dishes.some((d) => d.name === "Steak and ale pie")).toBe(true);
    expect(m.discounts.every((d) => d.siteId === "hgt")).toBe(true);
  });
  it("suggests three things, with the repricing worked from VAT-exclusive pence", () => {
    const m = buildMenu(ORGS[0], ORGS[0].sites.map((s) => s.id), "t", null);
    const a = adviseMenu(m);
    expect(a.length).toBeGreaterThan(0);
    const plough = m.dishes.filter((d) => d.quadrant === "ploughhorse").sort((x, y) => y.units - x.units)[0];
    if (plough) expect(a[0].impact).toBe(42 * plough.units);
  });
});

describe("WS Insights DishIQ", () => {
  it("maps dishes and discounts from pounds", () => {
    expect(mapDish({ dish_id: 9, name: "Fish pie", price: "16.50", cost: "4.10", quantity: "212" })).toEqual({ id: "9", name: "Fish pie", category: "Other", price: 1650, cost: 410, units: 212 });
    expect(mapDiscount({ site_id: 3, reason: "Walk-out", type: "void", count: 2, amount: "-48.00" })).toEqual({ siteId: "3", reason: "Walk-out", kind: "void", count: 2, amount: 4800 });
  });
});

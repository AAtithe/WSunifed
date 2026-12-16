import { describe, expect, it } from "vitest";
import { applyVariations, buildProject, totals } from "@/server/features/projects-data";
import { mapProject } from "@/server/connectors/projects";
import { ORGS } from "@/server/orgs";

describe("new sites", () => {
  it.each(ORGS.map((o) => [o.id, o] as const))("%s: spend never runs ahead of commitment, and the curve ends on the budget", (_k, o) => {
    const p = buildProject(o);
    for (const l of [...p.capital, ...p.preOpening]) expect(l.spent).toBeLessThanOrEqual(l.committed === 0 ? 0 : l.committed);
    expect(p.spend.budget.at(-1)).toBe(totals(p.capital).budget);
    expect(p.spend.actual[p.spend.actualCount - 1]).toBe(totals(p.capital).spent);
    expect(p.preOpening.every((l) => l.category !== "Contingency")).toBe(true);
  });
  it("draws an approved variation from the contingency and leaves the total alone", () => {
    const p = buildProject(ORGS[0]);
    const v = p.variations[0];
    const after = applyVariations(p, new Map([["variation:" + v.id, { state: "approved" }]]));
    expect(totals(after.capital).budget).toBe(totals(p.capital).budget);
    expect(after.capital.find((l) => l.category === v.category)!.budget).toBe(p.capital.find((l) => l.category === v.category)!.budget + v.amount);
    expect(applyVariations(p, new Map([["variation:" + v.id, { state: "rejected" }]])).capital).toEqual(p.capital);
  });
});

describe("Signal projects", () => {
  it("keeps capital and pre-opening apart and never shows spent above committed", () => {
    const m = mapProject({ code: "CHL", name: "Cheltenham", budget: { version: 2, status: "approved", lines: [{ category: "Kitchen", kind: "capital", amount: 100 }, { category: "Recruitment", kind: "preopening", amount: 40 }] }, actuals: [{ category: "Kitchen", kind: "capital", amount: 60 }, { category: "Recruitment", kind: "preopening", amount: 10 }], commitments: [{ category: "Kitchen", amount: 50 }] });
    expect(m.capital).toEqual([{ category: "Kitchen", budget: 100, committed: 60, spent: 60 }]);
    expect(m.preOpening).toEqual([{ category: "Recruitment", budget: 40, committed: 10, spent: 10 }]);
  });
});

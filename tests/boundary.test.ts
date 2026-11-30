import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));

const { capsFor, findPerson } = await import("@/server/directory");
const { getPortal, actionsFor } = await import("@/server/portal");
const { createLoginLink, consumeLoginLink } = await import("@/server/auth");

const userFor = (email: string) => {
  const p = findPerson(email)!;
  return { email: p.email, name: p.name, side: "CLIENT" as const, role: p.role, orgId: p.orgId, sites: p.sites ?? null, caps: capsFor(p.role) };
};

describe("the client data boundary", () => {
  it("gives a site manager their site and nothing else", async () => {
    const p = await getPortal(userFor("gm.shoreditch@harbourvine.example"));
    expect(p.org.sites.map((s) => s.id)).toEqual(["sho"]);
    expect(p.bills.items.every((b) => b.siteId === "sho")).toBe(true);
    expect(p.performance.sites.map((s) => s.siteId)).toEqual(["sho"]);
    expect(p.performance.pl).toEqual([]);
    expect(p.books.cash).toEqual([]);
    expect(p.tax.deadlines).toEqual([]);
  });
  it("shows the board nothing to approve", async () => {
    const u = userFor("board@harbourvine.example");
    expect(actionsFor(u, await getPortal(u))).toEqual([]);
  });
  it("asks the owner for payroll, bills and the VAT signature", async () => {
    const u = userFor("ceo@harbourvine.example");
    const ids = actionsFor(u, await getPortal(u)).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["payrun:pr-w35", "bills", "vat"]));
  });
  it("the demo pay run adds up", async () => {
    const p = await getPortal(userFor("ceo@harbourvine.example"));
    for (const r of p.payroll.runs) expect(r.gross - r.tax - r.ni - r.pension).toBe(r.net);
    const b = Object.fromEntries(p.tax.vat.boxes.map((x) => [x.box, x.value]));
    expect(b[1] + b[2]).toBe(b[3]);
    expect(b[3] - b[4]).toBe(b[5]);
  });
});

describe("sign-in links", () => {
  it("are made only for people in the directory and work once", () => {
    expect(createLoginLink("stranger@example.com")).toBeNull();
    const t = createLoginLink("fd@harbourvine.example", "/bills")!;
    expect(consumeLoginLink(t)).toEqual({ email: "fd@harbourvine.example", next: "/bills" });
    expect(consumeLoginLink(t)).toBeNull();
  });
  it("never carry an outside address as the next page", () => {
    const t = createLoginLink("fd@harbourvine.example", "//evil.example")!;
    expect(consumeLoginLink(t)?.next).toBeNull();
  });
});

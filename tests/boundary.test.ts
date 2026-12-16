import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));

const { capsFor, findPerson } = await import("@/server/directory");
const { getPortal, actionsFor } = await import("@/server/portal");
const { createLoginLink, consumeLoginLink } = await import("@/server/auth");

const userFor = (email: string, orgId?: string) => {
  const p = findPerson(email)!;
  const m = p.memberships.find((x) => x.orgId === (orgId ?? x.orgId))!;
  return { email: p.email, name: p.name, side: "CLIENT" as const, role: m.role, orgId: m.orgId, orgs: [], sites: m.sites ?? null, caps: capsFor(m.role), mfaVerified: false };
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

describe("groups", () => {
  it("gives each group its own sites and figures", async () => {
    const a = await getPortal(userFor("ceo@harbourvine.example", "hvg"));
    const b = await getPortal(userFor("ceo@harbourvine.example", "nti"));
    expect(a.org.name).toBe("Harbour & Vine Group");
    expect(b.org.name).toBe("Northgate Inns");
    expect(b.org.sites.length).toBe(5);
    expect(b.bills.items.every((x) => b.org.sites.some((s) => s.id === x.siteId))).toBe(true);
  });
  it("gives the same person a different role in each group", async () => {
    expect(actionsFor(userFor("ceo@harbourvine.example", "nti"), await getPortal(userFor("ceo@harbourvine.example", "nti")))).toEqual([]);
  });
});

describe("sign-in links", () => {
  it("are made only for people in the directory and work once", async () => {
    expect(await createLoginLink("stranger@example.com")).toBeNull();
    const t = (await createLoginLink("fd@harbourvine.example", "/bills"))!;
    expect(await consumeLoginLink(t)).toEqual({ email: "fd@harbourvine.example", next: "/bills" });
    expect(await consumeLoginLink(t)).toBeNull();
  });
  it("never carry an outside address as the next page", async () => {
    const t = (await createLoginLink("fd@harbourvine.example", "//evil.example"))!;
    expect((await consumeLoginLink(t))?.next).toBeNull();
  });
});

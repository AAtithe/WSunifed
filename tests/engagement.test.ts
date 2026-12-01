import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
const { buildEngagement, VAT_RATE } = await import("@/server/features/engagement-data");
const { feature, ratingsFor } = await import("@/server/features/engagement");
const { mapInvoice, mapService, mapLetter } = await import("@/server/connectors/wsop");
const { ORGS } = await import("@/server/orgs");
const { capsFor } = await import("@/server/directory");
const { store } = await import("@/server/store");

const owner = (orgId: string) => ({ email: `owner@${orgId}.example`, name: "Owner", side: "CLIENT" as const, role: "owner" as const, orgId, orgs: [], sites: null, caps: capsFor("owner"), mfaVerified: true });
const board = (orgId: string) => ({ ...owner(orgId), email: `board@${orgId}.example`, role: "board" as const, caps: capsFor("board") });

describe("the engagement", () => {
  it.each(ORGS.map((o) => [o.id, o] as const))("%s: invoices add up and the monthly figure counts each fee once", (_k, o) => {
    const e = buildEngagement(o);
    for (const i of e.invoices) { expect(i.net + i.vat).toBe(i.total); expect(i.vat).toBe(Math.round(i.net * VAT_RATE)); }
    const expected = e.services.reduce((a, s) => a + (s.price === null ? 0 : s.frequency === "monthly" ? s.price : s.frequency === "annual" ? Math.round(s.price / 12) : 0), 0);
    expect(e.monthly).toBe(expected);
    expect(e.services.find((s) => s.frequency === "once")!.price).toBeNull();
  });
  it("asks the owner to sign the letter and the board for nothing", async () => {
    const acts = await feature.actions!(owner("nti"), null as never);
    expect(acts.map((a) => a.id)).toContain("engagement:el-nti-2027");
    expect(acts.find((a) => a.id.startsWith("engagement:"))!.urgency).toBe("soon"); // sign by 18 Dec
    expect((await feature.actions!(owner("hvg"), null as never)).find((a) => a.id.startsWith("engagement:"))!.urgency).toBe("later");
    expect((await feature.actions!(board("hvg"), null as never))).toEqual([]);
  });
  it("refuses a letter that is not the group's, or one already signed", async () => {
    const check = feature.decisions!.engagement.check;
    expect(await check(owner("hvg"), null as never, "el-nti-2027", new Map())).toMatch(/not one of yours/);
    expect(await check(owner("hvg"), null as never, "el-hvg-2027-28", new Map([["engagement:el-hvg-2027-28", { state: "filed" }]]))).toMatch(/already/);
    expect(await check(owner("hvg"), null as never, "el-hvg-2027-28", new Map())).toBeNull();
  });
  it("keeps each person's latest rating and stops asking once they have rated", async () => {
    const o = owner("hvg");
    const e = buildEngagement(ORGS[0]);
    expect((await feature.actions!(o, null as never)).some((a) => a.id === "rate:pack:2026-10")).toBe(true);
    await store().append({ orgId: "hvg", kind: "rating", key: "pack:2026-10", data: { score: 2, comment: "Late" }, actor: { email: o.email, name: o.name } });
    await store().append({ orgId: "hvg", kind: "rating", key: "pack:2026-10", data: { score: 4, comment: "Better on reflection" }, actor: { email: o.email, name: o.name } });
    const mine = (await ratingsFor("hvg", e)).filter((r) => r.byEmail === o.email);
    expect(mine).toHaveLength(1);
    expect(mine[0].score).toBe(4);
    expect((await feature.actions!(o, null as never)).some((a) => a.id === "rate:pack:2026-10")).toBe(false);
  });
});

describe("WSOP mapping", () => {
  it("keeps a blank price as undecided, not nought", () => {
    expect(mapService({ code: "ADV", name: "Advice", service_line: "Advisory", recurs: "once", list_price: null, includes: [] }).price).toBeNull();
    expect(mapService({ code: "VAT", name: "VAT", service_line: "Tax", recurs: "annual", list_price: "2400.00", includes: [] }).price).toBe(240_000);
  });
  it("refuses an invoice that does not add up", () => {
    expect(mapInvoice({ number: "1", issued: "2026-11-01", due: "2026-11-15", net: "100.00", vat: "20.00", total: "120.00", status: "sent" })).toMatchObject({ total: 12_000, status: "due" });
    expect(() => mapInvoice({ number: "2", issued: "2026-11-01", due: "2026-11-15", net: "100.00", vat: "20.00", total: "121.00", status: "sent" })).toThrow(/does not add up/);
  });
  it("maps a letter", () => {
    expect(mapLetter({ id: "l1", title: "Letter", effective_from: "2027-04-01T00:00:00Z", sign_by: "2027-03-15", status: "sent" })).toEqual({ id: "l1", title: "Letter", effectiveFrom: "2027-04-01", signBy: "2027-03-15", status: "sent", changes: [] });
  });
});

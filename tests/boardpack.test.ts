import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
const { capsFor } = await import("@/server/directory");
const { orgSpec } = await import("@/server/orgs");
const { getPortal, recordDecision } = await import("@/server/portal");
const { demoPack } = await import("@/server/features/boardpack-data");
const { addComment, feature, packFor } = await import("@/server/features/boardpack");

const member = { email: "board@harbourvine.example", name: "Marcus Hale", side: "CLIENT" as const, role: "board" as const, orgId: "hvg", orgs: [], sites: null, caps: capsFor("board"), mfaVerified: true };
const gm = { ...member, role: "gm" as const, caps: capsFor("gm") };

describe("the board pack", () => {
  it("is the right quarter of each group's own year, and its P&L adds up", async () => {
    const p = await getPortal(member);
    const hvg = demoPack(orgSpec("hvg")!, p);
    expect(hvg.title).toBe("Board pack, quarter 2");
    expect(demoPack(orgSpec("nti")!, p).title).toBe("Board pack, quarter 3");
    const v = (l: string) => hvg.pl.find((x) => x.line === l)!.actual;
    expect(Math.abs(v("Gross profit") - (v("Turnover") - v("Cost of sales")))).toBeLessThanOrEqual(1);
    expect(hvg.risks.length).toBeGreaterThan(2);
  });
  it("takes comments by section, within limits", async () => {
    const p = await getPortal(member);
    expect(await addComment(member, p, "pl", "   ")).toMatch(/Write/);
    expect(await addComment(member, p, "nonsense", "x")).toMatch(/not a section/);
    expect(await addComment(member, p, "pl", "x".repeat(2001))).toMatch(/under/);
    expect(await addComment(gm, p, "pl", "hello")).toMatch(/does not see/);
    expect(await addComment(member, p, "pl", "Why is controllable cost over budget?")).toBeNull();
    expect((await packFor("hvg", p)).comments).toMatchObject([{ section: "pl", by: "Marcus Hale" }]);
  });
  it("is approved once, and then closed to comments", async () => {
    const p = await getPortal(member);
    const pack = await packFor("hvg", p);
    const check = (id: string) => feature.decisions!.boardpack.check(member, p, id, new Map());
    expect(await check("q9-2020")).toMatch(/not the current/);
    expect(await check(pack.id)).toBeNull();
    expect((await feature.actions!(member, p)).length).toBe(1);
    await recordDecision("hvg", `boardpack:${pack.id}`, "approved", member);
    expect(await check(pack.id)).toMatch(/approved by Marcus Hale/);
    expect(await feature.actions!(member, p)).toEqual([]);
    expect(await addComment(member, p, "risks", "late")).toMatch(/approved/);
  });
});

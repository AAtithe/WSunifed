import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));

const { actionsFor, getPortal } = await import("@/server/portal");
const { approveToken, buildBriefing, esc, readApproveToken, userFor } = await import("@/server/features/briefing-email");
const { GET } = await import("@/app/api/cron/briefing/route");

describe("Monday briefing", () => {
  it("greets the person, gives last week and one button per thing that needs them", async () => {
    const u = userFor("ceo@harbourvine.example", "hvg")!;
    const p = await getPortal(u);
    const acts = actionsFor(u, p);
    const b = buildBriefing(u, p, acts, { base: "https://one.test" });
    expect(b.subject).toBe(`Harbour & Vine Group: ${acts.length} things need you this week`);
    expect(b.html).toContain("Hi Olivia,");
    expect(b.html).toContain("Harbour &amp; Vine Group");
    expect(b.html).not.toMatch(/<(script|style|link)\b/i);
    expect((b.html.match(/>(Approve|Open)<\/a>/g) ?? []).length).toBe(acts.length);
    expect(b.html).toContain("https://one.test/approve/");
    expect(b.text).toContain("LAST WEEK");
    expect(b.text).not.toMatch(/[—!]/);
  });
  it("gives a site manager their site only and no approve link for payroll", async () => {
    const u = userFor("gm.shoreditch@harbourvine.example", "hvg")!;
    const p = await getPortal(u);
    const b = buildBriefing(u, p, actionsFor(u, p), { base: "https://one.test" });
    expect(b.html).not.toContain("/approve/");
    expect(b.text).not.toMatch(/Cash in the bank/);
  });
  it("escapes what it is given", () => {
    expect(esc(`<b onclick="x">Tom & 'Jo'</b>`)).toBe("&lt;b onclick=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/b&gt;");
  });
});

describe("approve links", () => {
  it("carry one person, one group and one decision, and expire after 48 hours", () => {
    const now = Date.UTC(2026, 10, 30, 7);
    const t = approveToken("hvg", "CEO@harbourvine.example", "payrun:pr-w35", now);
    expect(readApproveToken(t, now)).toMatchObject({ org: "hvg", email: "ceo@harbourvine.example", target: "payrun:pr-w35" });
    expect(readApproveToken(t, now + 49 * 3_600_000)).toBeNull();
    expect(readApproveToken(t.slice(0, -2) + "xx", now)).toBeNull();
  });
  it("are refused for a decision that must be made inside WS One", () => {
    expect(readApproveToken(approveToken("hvg", "ceo@harbourvine.example", "vat:vat-q3"))).toBeNull();
    expect(readApproveToken(approveToken("hvg", "ceo@harbourvine.example", "bill:b1"))).toBeNull();
  });
});

describe("the weekly job", () => {
  it("refuses without CRON_SECRET, and with the wrong one", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(new Request("https://x/api/cron/briefing", { headers: { authorization: "Bearer anything" } }))).status).toBe(401);
    process.env.CRON_SECRET = "right-secret";
    expect((await GET(new Request("https://x/api/cron/briefing", { headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
  });
  it("builds one for everybody in every group and says none were sent without email", async () => {
    process.env.CRON_SECRET = "right-secret";
    delete process.env.RESEND_API_KEY;
    const r = await GET(new Request("https://x/api/cron/briefing", { headers: { authorization: "Bearer right-secret" } }));
    const body = await r.json();
    expect(body.people).toBe(7); // five at Harbour & Vine, two at Northgate
    expect(body.sent).toBe(0);
    delete process.env.CRON_SECRET;
  });
});

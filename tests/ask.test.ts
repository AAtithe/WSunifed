import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));

// A stand-in for the SDK: first asks for a tool, then answers.
const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class RateLimitError extends APIError {}
  class Anthropic { beta = { messages: { create } }; static APIError = APIError; static RateLimitError = RateLimitError; }
  return { default: Anthropic };
});

const { capsFor, findPerson } = await import("@/server/directory");
const { getPortal } = await import("@/server/portal");
const { answer, offlineAnswer, runTool } = await import("@/server/features/ask-engine");

const userFor = (email: string) => {
  const p = findPerson(email)!; const m = p.memberships[0];
  return { email: p.email, name: p.name, side: "CLIENT" as const, role: m.role, orgId: m.orgId, orgs: [], sites: m.sites ?? null, caps: capsFor(m.role), mfaVerified: false };
};

afterEach(() => { delete process.env.ANTHROPIC_API_KEY; create.mockReset(); });

describe("Ask WS One, offline", () => {
  it("answers a site question with that site's figures and a link to it", async () => {
    const u = userFor("ceo@harbourvine.example");
    const a = offlineAnswer("How did Bath do on labour last week?", await getPortal(u), u);
    expect(a.text).toMatch(/Bath: sales £[\d,]+/);
    expect(a.text).toContain("labour 31.8%");
    expect(a.citations[0]).toMatchObject({ href: "/performance?site=bat", product: "insights" });
  });
  it("answers a supplier question from the bills", async () => {
    const u = userFor("fd@harbourvine.example");
    const a = offlineAnswer("How much have we spent with Cellar & Vine?", await getPortal(u), u);
    expect(a.text).toContain("Cellar & Vine Wines spend over the last 30 days: £38,124");
    expect(a.products).toContain("autoap");
  });
  it("tells a site manager that the group's cash is outside their role", async () => {
    const u = userFor("gm.shoreditch@harbourvine.example");
    const p = await getPortal(u);
    expect(runTool("cash", p, u, {})).toMatchObject({ refused: true });
    expect(offlineAnswer("how much cash is in the bank", p, u).text).toMatch(/outside your role/);
  });
  it("never shows a site manager another site", async () => {
    const u = userFor("gm.shoreditch@harbourvine.example");
    const a = offlineAnswer("How did Borough do last week?", await getPortal(u), u);
    expect(a.text).not.toContain("Borough");
    expect(a.text).toContain("Shoreditch");
  });
  it("lists what needs the person", async () => {
    const u = userFor("ceo@harbourvine.example");
    const a = await answer("What needs me this week?", await getPortal(u), u);
    expect(a.mode).toBe("offline");
    expect(a.text).toContain("Approve Week 35 payroll");
  });
});

describe("Ask WS One, with Claude", () => {
  it("runs the tool Claude asks for and returns its answer with the tool's citation", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    create
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "vat_and_deadlines", input: {} }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Your VAT is due on 7 Dec 2026 [Tax and deadlines]." }] });
    const u = userFor("ceo@harbourvine.example");
    const a = await answer("When is VAT due?", await getPortal(u), u);
    expect(a).toMatchObject({ mode: "claude", text: "Your VAT is due on 7 Dec 2026 [Tax and deadlines]." });
    expect(a.citations).toEqual([{ label: "Tax and deadlines", href: "/tax", product: "signal" }]);
    const first = create.mock.calls[0][0];
    expect(first.model).toBe("claude-opus-5-5");
    expect(first.fallbacks).toBe("default");
    const second = create.mock.calls[1][0];
    expect(second.messages[2].content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
    expect(JSON.parse(second.messages[2].content[0].content).text).toContain("net VAT to pay");
  });
  it("offers Claude only the tools the role holds", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "ok" }] });
    const u = userFor("payroll@harbourvine.example");
    await answer("anything", await getPortal(u), u);
    const names = create.mock.calls[0][0].tools.map((t: { name: string }) => t.name);
    expect(names).toContain("pay_runs");
    expect(names).not.toContain("cash");
    expect(names).not.toContain("bills");
  });
  it("falls back to the figures directly when Claude fails", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    create.mockRejectedValueOnce(new Error("down"));
    const u = userFor("ceo@harbourvine.example");
    const a = await answer("When is VAT due?", await getPortal(u), u);
    expect(a.mode).toBe("offline");
    expect(a.text).toMatch(/^The assistant is unavailable just now/);
  });
});

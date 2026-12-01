import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

const { buildDemo } = await import("@/server/portal/demo");
const { orgSpec } = await import("@/server/orgs");
const { evaluate, parseThresholds, DEFAULT_THRESHOLDS } = await import("@/server/features/alerts-engine");
const { forecast, inputsFromPortal } = await import("@/server/features/cash-engine");
const { capsFor } = await import("@/server/directory");
const { alertsFor } = await import("@/server/features/alerts");
const { store } = await import("@/server/store");

const hvg = buildDemo(orgSpec("hvg")!);
const nti = buildDemo(orgSpec("nti")!);
const ids = (a: { id: string }[]) => a.map((x) => x.id);

describe("the alerts engine", () => {
  it("flags sites over the labour limit, more serious the further over", () => {
    const a = evaluate(hvg, DEFAULT_THRESHOLDS, { today: "2026-11-30" });
    expect(a.find((x) => x.id === "labour:bat")).toMatchObject({ severity: "warning", title: "Bath labour at 31.8%" });
    expect(a.find((x) => x.id === "labour:bor")?.severity).toBe("warning");
    expect(ids(a)).not.toContain("labour:sho");
    const n = evaluate(nti, DEFAULT_THRESHOLDS, { today: "2026-11-30" });
    expect(n.find((x) => x.id === "labour:nwc")?.severity).toBe("serious");
    expect(n.find((x) => x.id === "gp:dur")?.severity).toBe("serious");
  });
  it("flags changed bank details as serious and price rises above the limit", () => {
    const a = evaluate(hvg, DEFAULT_THRESHOLDS, { today: "2026-11-30" });
    expect(a.find((x) => x.id === "bank:b5")?.severity).toBe("serious");
    expect(a.find((x) => x.id.startsWith("price:"))?.title).toMatch(/prices up 9%/);
    expect(ids(evaluate(hvg, { ...DEFAULT_THRESHOLDS, bankDetailChanges: false, priceRiseMaxPct: 10 }, { today: "2026-11-30" })).some((i) => i.startsWith("bank:") || i.startsWith("price:"))).toBe(false);
  });
  it("warns of a deadline inside the window, and not outside it", () => {
    expect(ids(evaluate(hvg, DEFAULT_THRESHOLDS, { today: "2026-11-30" }))).toContain("deadline:d1");
    expect(ids(evaluate(hvg, { ...DEFAULT_THRESHOLDS, deadlineDays: 3 }, { today: "2026-11-30" }))).not.toContain("deadline:d1");
  });
  it("raises the cash floor alert from the forecast's low point", () => {
    const cash = forecast(inputsFromPortal(hvg), DEFAULT_THRESHOLDS.cashFloor);
    const high = evaluate(hvg, { ...DEFAULT_THRESHOLDS, cashFloor: cash.low.closing + 100 }, { today: "2026-11-30", cash });
    expect(high.find((x) => x.id === "cash:low")?.severity).toBe("serious");
    const low = evaluate(hvg, { ...DEFAULT_THRESHOLDS, cashFloor: 100 }, { today: "2026-11-30", cash });
    expect(ids(low)).not.toContain("cash:low");
  });
  it("reports bank feeds that stopped or need renewing", () => {
    const a = evaluate(hvg, DEFAULT_THRESHOLDS, { today: "2026-11-30", feeds: [{ name: "VAT reserve", bank: "Starling", state: "expiring", expires: "2026-12-06" }, { name: "Main", bank: "Lloyds", state: "expired", expires: "2026-11-28" }] });
    expect(a.find((x) => x.id === "feed:VAT reserve")?.severity).toBe("warning");
    expect(a.find((x) => x.id === "feed:Main")?.severity).toBe("serious");
  });
  it("lists serious alerts first", () => {
    const a = evaluate(nti, DEFAULT_THRESHOLDS, { today: "2026-11-30" });
    const firstWarning = a.findIndex((x) => x.severity === "warning");
    expect(a.slice(firstWarning).every((x) => x.severity === "warning")).toBe(true);
  });
  it("keeps limits within sensible bounds", () => {
    const f = new Map<string, string>([["labourMaxPct", "200"], ["gpMinPct", ""], ["cashFloor", "£250,000"], ["deadlineDays", "0"], ["bankFeeds", "on"]]);
    expect(parseThresholds({ get: (k) => f.get(k) ?? null })).toMatchObject({ labourMaxPct: 60, gpMinPct: 68, cashFloor: 25_000_000, deadlineDays: 1, bankFeeds: true, bankDetailChanges: false });
  });
});

describe("acknowledging", () => {
  const owner = { email: "ceo@harbourvine.example", name: "Olivia Marsh", side: "CLIENT" as const, role: "owner" as const, orgId: "hvg", orgs: [], sites: null, caps: capsFor("owner"), mfaVerified: false };
  it("hides an alert until its figure moves", async () => {
    const before = (await alertsFor(owner, hvg)).alerts.find((a) => a.id === "labour:bat")!;
    expect(before.acknowledged).toBeNull();
    await store().append({ orgId: "hvg", kind: "alert.ack", key: "labour:bat", data: { fingerprint: before.fingerprint }, actor: owner });
    expect((await alertsFor(owner, hvg)).alerts.find((a) => a.id === "labour:bat")?.acknowledged?.by).toBe("Olivia Marsh");
    const moved = structuredClone(hvg);
    moved.performance.sites.find((s) => s.siteId === "bat")!.labourPct = 32.6;
    expect((await alertsFor(owner, moved)).alerts.find((a) => a.id === "labour:bat")?.acknowledged).toBeNull();
  });
  it("keeps group cash, bank feeds and tax dates from a site manager", async () => {
    const gm = { ...owner, email: "gm.shoreditch@harbourvine.example", role: "gm" as const, sites: ["sho"], caps: capsFor("gm") };
    const a = ids((await alertsFor(gm, hvg)).alerts);
    expect(a.some((i) => i.startsWith("cash:") || i.startsWith("feed:") || i.startsWith("deadline:"))).toBe(false);
  });
});

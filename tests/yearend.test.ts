import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
const { capsFor } = await import("@/server/directory");
const { orgSpec } = await import("@/server/orgs");
const { demoAccounts, fingerprint, lastYearEnd, loadYearEnd } = await import("@/server/features/yearend-data");
const { feature, canSendYearEnd } = await import("@/server/features/yearend");
const { keepFile } = await import("@/server/features/intake");
const { recordDecision } = await import("@/server/portal");

const owner = { email: "ceo@harbourvine.example", name: "Olivia Marsh", side: "CLIENT" as const, role: "owner" as const, orgId: "hvg", orgs: [], sites: null, caps: capsFor("owner"), mfaVerified: true };
const board = { ...owner, email: "board@harbourvine.example", name: "Marcus Hale", role: "board" as const, caps: capsFor("board") };
const check = (kind: "accounts" | "ct600", id: string) => feature.decisions![kind].check(owner, {} as never, id, new Map());
const pdf = (s: string) => Buffer.from("%PDF-1.7\n" + s);

describe("the year just ended", () => {
  it("is the latest year end on or before today", () => {
    expect(lastYearEnd("31 March")).toBe("2026-03-31");
    expect(lastYearEnd("31 December")).toBe("2025-12-31");
  });
  it("has accounts that add up", () => {
    const a = demoAccounts(orgSpec("hvg")!);
    const v = (k: string, rows = [...a.pl, ...a.bs]) => rows.find((l) => l.key === k)!.now;
    expect(v("gp")).toBe(v("turnover") + v("cos"));
    expect(v("pat")).toBe(v("pbt") + v("tax"));
    expect(v("nca")).toBe(v("stock") + v("debtors") + v("cash") + v("creditors"));
    expect(v("net")).toBe(v("fa") + v("nca") + v("loans"));
    expect(v("funds")).toBe(v("share") + v("reserve"));
    expect(v("funds")).toBe(v("net"));
    expect(-v("tax")).toBe(a.ct600.tax);
    expect(a.ct600.chargeable).toBe(a.ct600.profits + a.ct600.addBack - a.ct600.allowances);
    expect(a.ct600.payBy).toBe("2027-01-01");
  });
  it("fingerprints every figure", () => {
    const a = demoAccounts(orgSpec("hvg")!);
    expect(fingerprint(a)).toBe(fingerprint(structuredClone(a)));
    const b = structuredClone(a); b.bs[0].now += 1;
    expect(fingerprint(b)).not.toBe(fingerprint(a));
  });
  it("shows a year already filed as approved before WS One", async () => {
    const y = await loadYearEnd(orgSpec("nti")!);
    expect(y.signed.accounts?.by).toBe("Callum Firth");
    expect(y.requests.every((r) => r.state === "accepted")).toBe(true);
  });
});

describe("approving", () => {
  it("takes the accounts before the return, once, and lapses on changed figures", async () => {
    const y = await loadYearEnd(orgSpec("hvg")!);
    expect(y.signed.accounts).toBeNull();
    expect(await check("ct600", y.id)).toMatch(/accounts first/);
    expect(await check("accounts", "fy-2020-03-31")).toMatch(/not this year/);
    expect(await check("accounts", y.id)).toBeNull();

    await recordDecision("hvg", `accounts:${y.id}`, "filed", owner, "figures:" + "0".repeat(64));
    const lapsed = await loadYearEnd(orgSpec("hvg")!);
    expect(lapsed.signed.accounts?.lapsed).toBe(true);
    expect(await check("accounts", y.id)).toBeNull();

    await recordDecision("hvg", `accounts:${y.id}`, "filed", owner, "figures:" + y.figures);
    const signed = await loadYearEnd(orgSpec("hvg")!);
    expect(signed.signed.accounts).toMatchObject({ by: "Olivia Marsh", lapsed: false });
    expect(await check("accounts", y.id)).toMatch(/already approved/);
    expect(await check("ct600", y.id)).toBeNull();
  });
  it("asks the owner to approve and for the documents still needed", async () => {
    const acts = await feature.actions!(owner, {} as never);
    expect(acts.map((a) => a.id)).toEqual(expect.arrayContaining(["yearend:requests"]));
    expect(await feature.actions!(board, {} as never)).toEqual([]);
  });
});

describe("document requests", () => {
  it("turns a request to received when a file arrives, and refuses the same file twice", async () => {
    expect(canSendYearEnd(owner)).toBe(true);
    expect(canSendYearEnd(board)).toBe(false);
    const r = await keepFile(owner, "yearend", "stock", { name: "stock counts.pdf", bytes: pdf("counts") });
    expect(r.ok).toBe(true);
    const y = await loadYearEnd(orgSpec("hvg")!);
    expect(y.requests.find((x) => x.key === "stock")).toMatchObject({ state: "received" });
    expect(y.requests.find((x) => x.key === "bank")!.state).toBe("accepted");
    const again = await keepFile(owner, "yearend", "assets", { name: "copy.pdf", bytes: pdf("counts") });
    expect(again).toMatchObject({ ok: false });
  });
});

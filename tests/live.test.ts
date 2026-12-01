import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
const { loadPortal } = await import("@/server/portal");
const { orgSpec } = await import("@/server/orgs");

afterEach(() => { vi.unstubAllGlobals(); delete process.env.AUTOAP_API_URL; delete process.env.AUTOAP_API_TOKEN; });

describe("a live product", () => {
  it("is read through its connector, and labelled live", async () => {
    process.env.AUTOAP_API_URL = "https://ap.test"; process.env.AUTOAP_API_TOKEN = "t";
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
      expect(String(url)).toContain("/api/v1/invoices");
      return new Response(JSON.stringify({ items: [{ id: "x1", invoice_number: "N1", supplier_name: "Live Supplier", date: "2026-11-30", due_date: null, subtotal: "10.00", tax_vat: "2.00", total_amount: "12.00", status: "pending" }] }), { status: 200 });
    }));
    const p = await loadPortal(orgSpec("hvg")!);
    expect(p.bills.source).toMatchObject({ live: true, product: "autoap" });
    expect(p.bills.items[0]).toMatchObject({ supplier: "Live Supplier", total: 1200 });
  });
  it("that fails says so and shows nothing invented", async () => {
    process.env.AUTOAP_API_URL = "https://ap.test"; process.env.AUTOAP_API_TOKEN = "t";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 503 })));
    const p = await loadPortal(orgSpec("hvg")!);
    expect(p.bills.source.error).toMatch(/503/);
    expect(p.bills.items).toEqual([]);
  });
});

describe("a live product without site ids", () => {
  it("says which site is not set up rather than reading the wrong one", async () => {
    process.env.TEAMPAY_API_URL = "https://tp.test"; process.env.TEAMPAY_API_TOKEN = "t";
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => { calls.push(String(url)); return new Response(JSON.stringify({ items: [] }), { status: 200 }); }));
    const p = await loadPortal(orgSpec("hvg")!);
    expect(p.payroll.source.error).toMatch(/Shoreditch has no teampay site id/);
    expect(calls.some((c) => c.includes("/tronc/sites/sho"))).toBe(false);
    delete process.env.TEAMPAY_API_URL; delete process.env.TEAMPAY_API_TOKEN;
  });
});

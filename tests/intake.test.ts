import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
const { capsFor } = await import("@/server/directory");
const { checkFile, receiveBill, recentUploads, sniff, supplierLinks, feature, UPLOAD_LIMIT } = await import("@/server/features/intake");
const { getPortal } = await import("@/server/portal");
const { unseal } = await import("@/server/session");

const gm = { email: "gm.shoreditch@harbourvine.example", name: "Priya Shah", side: "CLIENT" as const, role: "gm" as const, orgId: "hvg", orgs: [], sites: ["sho"], caps: capsFor("gm"), mfaVerified: false };
const pdf = (s: string) => Buffer.from("%PDF-1.4\n" + s);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe("what a file is", () => {
  it("is read from its bytes, not its name", () => {
    expect(sniff(pdf("x"))).toBe("pdf");
    expect(sniff(png)).toBe("image");
    expect(sniff(Buffer.from("MZ\x90\x00binary"))).toBeNull();
    expect(checkFile({ name: "bill.pdf", size: 12, bytes: Buffer.from("MZ\x90\x00binary") }, "bill")).toMatch(/not one/);
    expect(checkFile({ name: "bill.png", size: 12, bytes: pdf("x") }, "bill")).toMatch(/not one/);
    expect(checkFile({ name: "bill.pdf", size: 12, bytes: pdf("x") }, "bill")).toBeNull();
  });
  it("allows spreadsheets for the year end only, and keeps to 4 MB", () => {
    const csv = Buffer.from("date,amount\n2026-03-31,100\n");
    expect(checkFile({ name: "stock.csv", size: csv.length, bytes: csv }, "yearend")).toBeNull();
    expect(checkFile({ name: "stock.csv", size: csv.length, bytes: csv }, "bill")).toMatch(/PDF or a photo/);
    expect(checkFile({ name: "big.pdf", size: UPLOAD_LIMIT + 1, bytes: pdf("x") }, "bill")).toMatch(/limit is 4 MB/);
    expect(checkFile({ name: "empty.pdf", size: 0, bytes: Buffer.alloc(0) }, "bill")).toMatch(/empty/);
  });
});

describe("sending a bill in", () => {
  it("queues it, refuses the same bill twice, and counts it on the badge", async () => {
    const r = await receiveBill(gm, { name: "Coastline 20940.pdf", bytes: pdf("coastline 20940") });
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toMatch(/queued/);
    const twice = await receiveBill(gm, { name: "again.pdf", bytes: pdf("coastline 20940") });
    expect(twice.ok).toBe(false);
    expect(twice.message).toMatch(/already have/);
    expect((await recentUploads("hvg"))[0]).toMatchObject({ name: "Coastline 20940.pdf", state: "queued" });
    expect(await feature.badge!(gm, {} as never)).toBe(1);
  });
  it("is refused for a role without it, and for staff", async () => {
    const payroll = { ...gm, role: "payroll" as const, caps: capsFor("payroll") };
    expect((await receiveBill(payroll, { name: "a.pdf", bytes: pdf("p") })).ok).toBe(false);
    expect((await receiveBill({ ...gm, side: "WS" }, { name: "b.pdf", bytes: pdf("s") })).ok).toBe(false);
  });
  it("gives each supplier its own signed link", async () => {
    const links = await supplierLinks(gm, await getPortal(gm));
    expect(links.length).toBeGreaterThan(2);
    const token = links[0].url.split("/upload/")[1];
    expect(unseal<{ o: string; s: string }>(token)).toMatchObject({ o: "hvg", s: links[0].supplier });
    expect(new Set(links.map((l) => l.url)).size).toBe(links.length);
  });
});

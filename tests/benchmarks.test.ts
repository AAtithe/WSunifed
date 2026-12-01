import { describe, expect, it } from "vitest";
import { compare, MIN_PEERS, peersFor, quantile, type Figures } from "@/server/features/benchmarks-data";
import { memoryStore } from "@/server/store/memory";

const src = { product: "insights" as const, live: false, asAt: "t" };
const own: Figures = { labour: 29.8, gp: 71.1, prime: 58.7, sph: 2952, salesPerSite: 4_860_000, ebitda: 15.4 };

describe("peer benchmarks", () => {
  it("works quartiles by interpolation", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4, 5], 0.25)).toBe(2);
  });
  it("is withheld below the minimum number of peers", () => {
    const b = compare("Restaurants", own, peersFor("Restaurants", MIN_PEERS - 1), src);
    expect(b.withheld).toBe(true);
    expect(b.rows).toEqual([]);
  });
  it("reads lower as better for labour and prime cost", () => {
    const peers = peersFor("Restaurants", 10).map((p) => ({ ...p, labour: 35 }));
    const b = compare("Restaurants", { ...own, labour: 25 }, peers, src);
    expect(b.rows.find((r) => r.measure.key === "labour")).toMatchObject({ better: 100, band: "top quarter" });
  });
  it("draws pubs from pub peers, the same set every time", () => {
    expect(peersFor("Pubs, 3 to 6 sites")).toEqual(peersFor("Pubs, 3 to 6 sites"));
    expect(peersFor("Pubs, 3 to 6 sites").length).toBeGreaterThanOrEqual(MIN_PEERS);
    expect(peersFor("Pubs")[0].gp).not.toBe(peersFor("Restaurants")[0].gp);
  });
  it("never puts a single peer's figure in what it returns", () => {
    const b = compare("Restaurants", own, peersFor("Restaurants"), src);
    expect(Object.keys(b.rows[0]).sort()).toEqual(["band", "better", "max", "measure", "median", "min", "own", "p25", "p75"]);
  });
});

describe("benchmark consent", () => {
  it("is an append-only record where the latest decision stands", async () => {
    const s = memoryStore();
    const me = { email: "ceo@harbourvine.example", name: "Olivia Marsh" };
    await s.append({ orgId: "hvg", kind: "consent", key: "benchmarks", data: { given: true }, actor: me });
    await s.append({ orgId: "hvg", kind: "consent", key: "benchmarks", data: { given: false }, actor: me });
    const [latest] = await s.events<{ given: boolean }>({ orgId: "hvg", kinds: ["consent"], key: "benchmarks", limit: 1 });
    expect(latest.data.given).toBe(false);
    expect((await s.events({ orgId: "hvg", kinds: ["consent"] })).length).toBe(2);
  });
});

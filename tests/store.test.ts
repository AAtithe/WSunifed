import { describe, expect, it } from "vitest";
import { Client } from "pg";
import { memoryStore } from "@/server/store/memory";
import { postgresStore } from "@/server/store/postgres";
import type { Store } from "@/server/store/types";

const pgUrl = process.env.TEST_DATABASE_URL;
const kinds: [string, () => Store][] = [["memory", memoryStore]];
if (pgUrl) kinds.push(["postgres", () => postgresStore(pgUrl)]);

const me = { email: "fd@harbourvine.example", name: "Daniel Okafor" };
const org = "test-" + Math.random().toString(36).slice(2);

describe.each(kinds)("%s store", (_name, make) => {
  const s = make();
  it("appends events and reads them newest first", async () => {
    await s.append({ orgId: org, kind: "decision", key: "bill:b1", data: { state: "approved" }, actor: me });
    await s.append({ orgId: org, kind: "decision", key: "bill:b1", data: { state: "rejected" }, actor: me });
    const got = await s.events<{ state: string }>({ orgId: org, kinds: ["decision"], key: "bill:b1" });
    expect(got.map((e) => e.data.state)).toEqual(["rejected", "approved"]);
    expect(got[0].actor).toEqual(me);
  });
  it("keeps settings and records who changed them", async () => {
    await s.setSetting(org, "alerts", { labour: 30 }, me);
    expect(await s.getSetting(org, "alerts")).toEqual({ labour: 30 });
    expect((await s.events({ orgId: org, kinds: ["setting"] }))[0].key).toBe("alerts");
  });
  it("spends a reference once", async () => {
    const ref = "r-" + org;
    expect(await s.spend(ref, Date.now() + 60_000)).toBe(true);
    expect(await s.spend(ref, Date.now() + 60_000)).toBe(false);
  });
  it("uses a recovery code once", async () => {
    await s.mfaSet(org + "@x.example", { secretSeal: "sealed", recovery: ["h1", "h2"] });
    expect(await s.mfaUseRecovery(org + "@x.example", "h1")).toBe(true);
    expect(await s.mfaUseRecovery(org + "@x.example", "h1")).toBe(false);
    expect((await s.mfaGet(org + "@x.example"))?.recovery).toEqual(["h2"]);
  });
  it("stores a file and lists it without its bytes", async () => {
    await s.putFile({ id: "f-" + org, orgId: org, purpose: "bill", ref: "", name: "a.pdf", type: "application/pdf", size: 3, sha256: "abc", byEmail: me.email, bytes: Buffer.from("pdf") });
    const list = await s.listFiles(org, "bill");
    expect(list[0]).toMatchObject({ name: "a.pdf", size: 3 });
    expect("bytes" in list[0]).toBe(false);
    expect((await s.getFile(org, "f-" + org))?.bytes.toString()).toBe("pdf");
  });
});

describe.runIf(pgUrl)("postgres events table", () => {
  it("refuses an update or a delete", async () => {
    const c = new Client({ connectionString: pgUrl });
    await c.connect();
    await expect(c.query("update events set kind = 'x' where org_id = $1", [org])).rejects.toThrow(/append only/);
    await expect(c.query("delete from events where org_id = $1", [org])).rejects.toThrow(/append only/);
    await c.end();
  });
});

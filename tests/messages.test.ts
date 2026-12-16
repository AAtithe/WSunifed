import { describe, expect, it } from "vitest";
import { foldThreads } from "@/server/features/messages";
import { mapThread } from "@/server/connectors/wsop";
import type { Thread } from "@/server/portal/types";
import type { StoredEvent } from "@/server/store/types";

const base: Thread[] = [
  { id: "t1", subject: "Labour", status: "waiting_on_you", messages: [{ from: "Sophie Bennett", side: "WS", at: "2026-11-27T16:10:00Z", text: "Can we meet?" }] },
  { id: "t3", subject: "October pack", status: "resolved", messages: [{ from: "Owner", side: "CLIENT", at: "2026-11-05T08:15:00Z", text: "Why?" }, { from: "Sophie Bennett", side: "WS", at: "2026-11-05T10:30:00Z", text: "Because." }] },
];
let id = 0;
const ev = (kind: string, key: string, email: string, at: string, data: Record<string, string>): StoredEvent<{ text?: string; subject?: string }> =>
  ({ id: ++id, orgId: "hvg", kind, key, data, actor: { email, name: email.split("@")[0] }, at });

describe("messages", () => {
  it("are waiting on you while WS spoke last, and with your team once you reply", () => {
    expect(foldThreads(base, []).find((t) => t.id === "t1")!.status).toBe("waiting_on_you");
    const after = foldThreads(base, [ev("message", "t1", "ceo@harbourvine.example", "2026-11-30T09:00:00Z", { text: "Thursday at 10" })]);
    const t1 = after.find((t) => t.id === "t1")!;
    expect(t1.status).toBe("open");
    expect(t1.messages.at(-1)).toMatchObject({ side: "CLIENT", text: "Thursday at 10" });
  });
  it("treat a firm address as the firm's side", () => {
    const t = foldThreads(base, [
      ev("message", "t1", "ceo@harbourvine.example", "2026-11-30T09:00:00Z", { text: "Thursday?" }),
      ev("message", "t1", "s.bennett@williamsstanley.co", "2026-11-30T10:00:00Z", { text: "Thursday at 10, booked." }),
    ]).find((x) => x.id === "t1")!;
    expect(t.status).toBe("waiting_on_you");
  });
  it("keep a resolved thread resolved until someone writes in it", () => {
    expect(foldThreads(base, []).find((t) => t.id === "t3")!.status).toBe("resolved");
    expect(foldThreads(base, [ev("message", "t3", "ceo@harbourvine.example", "2026-11-30T09:00:00Z", { text: "One more" })]).find((t) => t.id === "t3")!.status).toBe("open");
  });
  it("start a new thread, and ignore a reply to a thread that does not exist", () => {
    const ts = foldThreads(base, [
      ev("thread", "m-1", "fd@harbourvine.example", "2026-11-30T11:00:00Z", { subject: "New supplier", text: "Can we add one?" }),
      ev("message", "nope", "fd@harbourvine.example", "2026-11-30T11:05:00Z", { text: "Lost" }),
    ]);
    expect(ts[0]).toMatchObject({ id: "m-1", subject: "New supplier", status: "open" });
    expect(ts.some((t) => t.id === "nope")).toBe(false);
  });
  it("maps a WSOP thread", () => {
    expect(mapThread({ id: "w1", subject: "S", resolved: false, messages: [{ from_name: "Leo Grant", from_side: "ws", sent_at: "2026-11-30T09:00:00Z", body: "Hi" }] })).toMatchObject({ status: "waiting_on_you", messages: [{ side: "WS", from: "Leo Grant" }] });
  });
});

import "server-only";
import type { CurrentUser } from "../auth";
import { ConnectorError, isConfigured } from "../connectors/http";
import { liveThreads } from "../connectors/wsop";
import { orgSpec } from "../orgs";
import type { Portal, Thread } from "../portal/types";
import { store, type StoredEvent } from "../store";
import type { Feature } from "./types";

// Messages between a group and its WS team. Threads come from WSOP when it is connected
// (else the demonstration threads); what people write in WS One is kept as events in the
// append-only log, so a reply is part of the record, and sent on to WSOP when connected.

export const MAX_TEXT = 4000;
export const MAX_SUBJECT = 140;

const isFirm = (email: string | undefined) => Boolean(email && email.toLowerCase().endsWith("@williamsstanley.co"));

// The thread list with what people wrote here folded in, and each thread's status worked
// out from its last message: waiting on you when WS spoke last, open when you did.
export function foldThreads(base: Thread[], events: StoredEvent<{ text?: string; subject?: string }>[]): Thread[] {
  const threads = new Map<string, Thread & { touched: boolean }>(base.map((t) => [t.id, { ...t, messages: [...t.messages], touched: false }]));
  for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id)) {
    const side = isFirm(e.actor?.email) ? ("WS" as const) : ("CLIENT" as const);
    const msg = { from: e.actor?.name ?? "Someone", side, at: e.at, text: e.data.text ?? "" };
    if (e.kind === "thread" && !threads.has(e.key)) threads.set(e.key, { id: e.key, subject: e.data.subject ?? "Message", status: "open", messages: [msg], touched: true });
    else if (e.kind === "message" && threads.has(e.key)) { const t = threads.get(e.key)!; t.messages.push(msg); t.touched = true; }
  }
  return [...threads.values()].map(({ touched, ...t }): Thread => {
    if (t.status === "resolved" && !touched) return t;
    const last = t.messages.at(-1);
    return { ...t, status: last?.side === "WS" ? "waiting_on_you" : "open" };
  }).sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
}

export async function threadsFor(user: CurrentUser, p: Portal): Promise<{ threads: Thread[]; error?: string }> {
  let base = p.threads, error: string | undefined;
  const spec = orgSpec(user.orgId);
  if (isConfigured("wsop") && spec) {
    try { base = await liveThreads(spec.refs); } catch (e) { base = []; error = e instanceof ConnectorError ? e.message : "Could not be read."; }
  }
  const events = await store().events<{ text?: string; subject?: string }>({ orgId: user.orgId, kinds: ["thread", "message"], limit: 2000 });
  return { threads: foldThreads(base, events), error };
}

// Email to the WS team (or the client) about a message. Resend when configured; otherwise
// the message is recorded and WSOP's own notifications carry it once connected.
export async function notify(to: string, subject: string, text: string): Promise<"emailed" | "recorded"> {
  if (!process.env.RESEND_API_KEY) return "recorded";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "WS One <one@williamsstanley.co>", to, subject, text }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  return r?.ok ? "emailed" : "recorded";
}

const waiting = (ts: Thread[]) => ts.filter((t) => t.status === "waiting_on_you");

export const feature: Feature = {
  key: "messages",
  async actions(user, p) {
    if (!user.caps.has("requests") || user.side === "WS") return [];
    return waiting((await threadsFor(user, p)).threads).map((t) => ({
      id: "thread:" + t.id, product: "wsop" as const, title: `Reply to ${t.messages.at(-1)!.from}`, detail: t.subject,
      amount: null, due: null, href: "/requests#" + t.id, urgency: "later" as const,
    }));
  },
  async badge(user, p) {
    return user.caps.has("requests") && user.side !== "WS" ? waiting((await threadsFor(user, p)).threads).length : 0;
  },
  async jumps(user, p) {
    if (!user.caps.has("requests")) return [];
    return [{ label: "Write to your team", href: "/requests#new", group: "Messages" }, ...(await threadsFor(user, p)).threads.map((t) => ({ label: t.subject, href: "/requests#" + t.id, group: "Message" }))];
  },
};

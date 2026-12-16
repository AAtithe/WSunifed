"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/server/auth";
import { isConfigured } from "@/server/connectors/http";
import { sendMessageLive } from "@/server/connectors/wsop";
import { MAX_SUBJECT, MAX_TEXT, notify, threadsFor } from "@/server/features/messages";
import { orgSpec } from "@/server/orgs";
import { getPortal } from "@/server/portal";
import { newId } from "@/server/session";
import { store } from "@/server/store";

export interface MsgState { ok?: string; error?: string; at?: number }

function allowed(user: CurrentUser | null): string | null {
  if (!user) return "Your session has ended. Sign in again.";
  if (!user.caps.has("requests")) return "Your role does not include messages.";
  if (user.side === "WS" && user.staffAccess !== "write") return "Your WSOP access is read only, so you cannot reply here.";
  return null;
}

// Who hears about a message: the client director when the client writes; when the firm
// writes, WSOP's own notifications reach the client (recorded here until then).
async function tellTheOtherSide(user: CurrentUser, subject: string, text: string) {
  const spec = orgSpec(user.orgId)!;
  if (user.side === "WS") return "recorded" as const;
  return notify(spec.team[0].email, `${spec.name}: ${subject}`, `${user.name} wrote in WS One:\n\n${text}\n\nReply in WS One or WSOP.`);
}

export async function reply(_: MsgState, form: FormData): Promise<MsgState> {
  const user = await getCurrentUser();
  const why = allowed(user);
  if (why) return { error: why };
  const u = user!;
  const threadId = String(form.get("thread") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (!text) return { error: "Write something first." };
  if (text.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT.toLocaleString("en-GB")} characters.` };
  const { threads } = await threadsFor(u, await getPortal(u));
  const thread = threads.find((t) => t.id === threadId);
  if (!thread) return { error: "That conversation is not one of yours." };
  const notified = await tellTheOtherSide(u, thread.subject, text);
  await store().append({ orgId: u.orgId, kind: "message", key: thread.id, data: { text, notified }, actor: { email: u.email, name: u.name } });
  const spec = orgSpec(u.orgId)!;
  if (isConfigured("wsop")) await sendMessageLive(spec.refs, { threadId: thread.id, body: text, email: u.email, name: u.name }).catch(() => null);
  revalidatePath("/", "layout");
  return { ok: notified === "emailed" ? `Sent. ${spec.team[0].name} has been emailed.` : "Sent.", at: Date.now() };
}

export async function startThread(_: MsgState, form: FormData): Promise<MsgState> {
  const user = await getCurrentUser();
  const why = allowed(user);
  if (why) return { error: why };
  const u = user!;
  const subject = String(form.get("subject") ?? "").trim();
  const text = String(form.get("text") ?? "").trim();
  if (!subject) return { error: "Give it a subject." };
  if (subject.length > MAX_SUBJECT) return { error: `Keep the subject under ${MAX_SUBJECT} characters.` };
  if (!text) return { error: "Write something first." };
  if (text.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT.toLocaleString("en-GB")} characters.` };
  const id = "m-" + newId(9);
  const notified = await tellTheOtherSide(u, subject, text);
  await store().append({ orgId: u.orgId, kind: "thread", key: id, data: { subject, text, notified }, actor: { email: u.email, name: u.name } });
  const spec = orgSpec(u.orgId)!;
  if (isConfigured("wsop")) await sendMessageLive(spec.refs, { subject, body: text, email: u.email, name: u.name }).catch(() => null);
  revalidatePath("/", "layout");
  return { ok: notified === "emailed" ? `Sent. ${spec.team[0].name} has been emailed.` : "Sent to your team.", at: Date.now() };
}

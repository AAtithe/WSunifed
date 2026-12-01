"use server";
import { headers } from "next/headers";
import { getCurrentUser } from "@/server/auth";
import { store } from "@/server/store";
import { briefingFor } from "@/server/features/briefing";
import { sendBriefing } from "@/server/features/briefing-email";

export async function sendToMe(): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Your session has ended. Sign in again." };
  const h = await headers();
  const base = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const b = await briefingFor(user, base);
  const r = await sendBriefing(user.email, b);
  await store().append({ orgId: user.orgId, kind: "briefing", key: user.email, data: { subject: b.subject, sent: r.sent, why: r.why ?? null, by: "preview" }, actor: { email: user.email, name: user.name } });
  return r.sent ? { ok: true, message: `Sent to ${user.email}.` } : { ok: false, message: `Not sent. ${r.why}` };
}

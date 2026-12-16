"use server";
import { getCurrentUser } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { store } from "@/server/store";
import { answer, type Answer } from "@/server/features/ask-engine";

// Every question and answer is kept, as the record of what WS One told whom.
export async function ask(question: string): Promise<Answer> {
  const user = await getCurrentUser();
  if (!user) return { text: "Your session has ended. Sign in again.", citations: [], products: [], mode: "offline" };
  if (!user.caps.has("ask")) return { text: "Asking questions is not part of your role.", citations: [], products: [], mode: "offline" };
  const p = await getPortal(user);
  const a = await answer(question, p, user);
  await store().append({ orgId: user.orgId, kind: "ask", data: { q: question.slice(0, 600), a: a.text, mode: a.mode, products: a.products }, actor: { email: user.email, name: user.name } });
  return a;
}

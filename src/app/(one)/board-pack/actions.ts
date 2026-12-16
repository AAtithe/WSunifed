"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth";
import { addComment } from "@/server/features/boardpack";
import { getPortal } from "@/server/portal";

export interface CommentState { error?: string; ok?: boolean; n?: number }

export async function comment(prev: CommentState, form: FormData): Promise<CommentState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Sign in again." };
  const why = await addComment(user, await getPortal(user), String(form.get("section") ?? ""), String(form.get("text") ?? ""));
  if (why) return { error: why };
  revalidatePath("/board-pack");
  return { ok: true, n: (prev.n ?? 0) + 1 };
}

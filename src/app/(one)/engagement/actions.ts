"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth";
import { isConfigured } from "@/server/connectors/http";
import { sendRatingLive } from "@/server/connectors/wsop";
import { buildEngagement } from "@/server/features/engagement-data";
import { notify } from "@/server/features/messages";
import { orgSpec } from "@/server/orgs";
import { store } from "@/server/store";

export interface RateState { ok?: string; error?: string }

// A rating of a pack, 1 to 5, with an optional comment. Kept in the append-only log; a
// later rating by the same person replaces theirs on screen and both stay on the record.
// A score of 3 or less goes straight to the client director.
export async function rate(_: RateState, form: FormData): Promise<RateState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Sign in again." };
  if (!user.caps.has("engagement") || user.side === "WS") return { error: "Ratings are for the client to give." };
  const spec = orgSpec(user.orgId);
  if (!spec) return { error: "Unknown group." };
  const e = buildEngagement(spec);
  const pack = e.packs.find((p) => p.key === String(form.get("pack") ?? ""));
  if (!pack) return { error: "That pack is not one of yours." };
  const score = Number(form.get("score"));
  if (!Number.isInteger(score) || score < 1 || score > 5) return { error: "Choose a score from 1 to 5." };
  const comment = String(form.get("comment") ?? "").trim().slice(0, 1000);

  let notified: "emailed" | "recorded" | "not needed" = "not needed";
  if (score <= 3) notified = await notify(spec.team[0].email, `${spec.name} rated the ${pack.title.toLowerCase()} ${score} out of 5`,
    `${user.name} rated the ${pack.title.toLowerCase()} ${score} out of 5.\n\n${comment || "No comment given."}\n\nWS One`);
  await store().append({ orgId: user.orgId, kind: "rating", key: pack.key, data: { score, comment, notified }, actor: { email: user.email, name: user.name } });
  if (isConfigured("wsop")) await sendRatingLive(spec.refs, { pack: pack.key, score, comment, email: user.email }).catch(() => null);
  revalidatePath("/", "layout");
  return { ok: score <= 3 ? `Thank you. ${spec.team[0].name} has been told and will be in touch.` : "Thank you. Your client director sees every rating." };
}

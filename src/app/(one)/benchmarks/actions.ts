"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser, refuseDecision } from "@/server/auth";
import { store } from "@/server/store";

// A "use server" file exports only actions, so the wording stays here.
const CONSENT_WORDING = "Our figures may join an anonymised peer set that Williams, Stanley & Co uses to benchmark hospitality clients. No figure is shown that could identify the group, and any client sees only ranges and medians drawn from at least eight groups. Consent can be withdrawn at any time.";

// The owner's decision, kept as an append-only event: the latest one stands.
export async function recordConsent(given: boolean): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };
  const refusal = refuseDecision(user, "people.manage");
  if (refusal) return { ok: false, error: refusal };
  await store().append({ orgId: user.orgId, kind: "consent", key: "benchmarks", data: { given, wording: CONSENT_WORDING }, actor: { email: user.email, name: user.name } });
  revalidatePath("/", "layout");
  return { ok: true };
}

"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser, markMfaVerified } from "@/server/auth";
import { store } from "@/server/store";
import { hashRecovery, newRecoveryCodes, newSecret, openSecret, sealSecret, verifyCode } from "@/server/totp";

export interface MfaState { error?: string; ok?: string; recovery?: string[] }

const actor = (u: { email: string; name: string }) => ({ email: u.email, name: u.name });

// Enrolment: the secret is made on the server, held sealed in a short-lived pending
// setting until a first code proves the app has it, then stored with recovery codes.
export async function startEnrol(): Promise<{ secret: string } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in again." };
  const secret = newSecret();
  await store().setSetting("person:" + user.email, "mfa.pending", { seal: sealSecret(secret), at: Date.now() }, actor(user));
  return { secret };
}

export async function confirmEnrol(_: MfaState, form: FormData): Promise<MfaState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in again." };
  const pending = await store().getSetting<{ seal: string; at: number }>("person:" + user.email, "mfa.pending");
  if (!pending || pending.at < Date.now() - 15 * 60_000) return { error: "That set-up has expired. Start again." };
  const secret = openSecret(pending.seal);
  if (verifyCode(secret, String(form.get("code") ?? "").trim()) === null) return { error: "That code does not match. Check the time on your phone and try the next code." };
  const recovery = newRecoveryCodes();
  await store().mfaSet(user.email, { secretSeal: pending.seal, recovery: recovery.map(hashRecovery) });
  await store().append({ orgId: user.orgId, kind: "mfa", key: "enrolled", actor: actor(user) });
  await markMfaVerified();
  revalidatePath("/", "layout");
  return { ok: "Your authenticator is set up.", recovery };
}

export async function verify(_: MfaState, form: FormData): Promise<MfaState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in again." };
  const rec = await store().mfaGet(user.email);
  if (!rec) return { error: "Set up your authenticator first." };
  const code = String(form.get("code") ?? "").trim();
  let ok = false;
  if (/^\d{6}$/.test(code)) {
    const step = verifyCode(openSecret(rec.secretSeal), code);
    // One use per 30-second step, as Signal does.
    ok = step !== null && (await store().spend(`totp:${user.email}:${step}`, Date.now() + 120_000));
  } else ok = await store().mfaUseRecovery(user.email, hashRecovery(code));
  await store().append({ orgId: user.orgId, kind: "mfa", key: ok ? "verified" : "refused", actor: actor(user) });
  if (!ok) return { error: "That code did not work. Each code works once." };
  await markMfaVerified();
  revalidatePath("/", "layout");
  return { ok: "Confirmed. You can approve and sign for the next 12 hours." };
}

"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createLoginLink, isDemo, startClientSession } from "@/server/auth";
import { findPerson } from "@/server/directory";
import { isFirmEmail } from "@/lib/wsop-sso";

export interface LinkState { sent?: boolean; email?: string; devLink?: string; error?: string }

// Sends a sign-in link. The answer is the same whether or not the address is known,
// so the page cannot be used to find out who our clients are.
export async function requestLink(_: LinkState, form: FormData): Promise<LinkState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const next = String(form.get("next") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That does not look like an email address." };
  if (isFirmEmail(email) && process.env.WSOP_SSO_KEYS) return { error: "Williams, Stanley & Co staff sign in with WSOP, below." };

  const token = await createLoginLink(email, next);
  const h = await headers();
  const base = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const link = token ? `${base}/auth/callback?token=${encodeURIComponent(token)}` : null;

  if (link && process.env.RESEND_API_KEY) {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "WS One <one@williamsstanley.co>",
        to: email,
        subject: "Your WS One sign-in link",
        text: `Sign in to WS One:\n\n${link}\n\nThe link works once and lasts 20 minutes. If you did not ask for it, ignore this email.\n\nWilliams, Stanley & Co`,
      }),
    }).catch(() => null);
  }
  const showLink = process.env.NODE_ENV !== "production" || isDemo();
  return { sent: true, email, devLink: showLink && link && !process.env.RESEND_API_KEY ? link : undefined };
}

// Demonstration only: open a session as one of the demo people without an email.
// Off as soon as WS_ONE_DEMO=false, and only for the demo directory.
export async function demoSignIn(form: FormData) {
  if (!isDemo()) redirect("/login");
  const email = String(form.get("email") ?? "");
  if (!email.endsWith(".example") || !findPerson(email)) redirect("/login");
  await startClientSession(email, "demo");
  redirect("/");
}

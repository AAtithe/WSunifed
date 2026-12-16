import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { parseKeys, safeNext, SsoError, verifyAssertion } from "@/lib/wsop-sso";
import { startStaffSession } from "@/server/auth";
import { store } from "@/server/store";

const SSO_COOKIE = "wsone_sso";

function back(req: Request, error: string) {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", error);
  const res = NextResponse.redirect(url, { status: 303 });
  res.cookies.set(SSO_COOKIE, "", { path: "/sso/wsop", maxAge: 0, secure: true, sameSite: "none", httpOnly: true });
  return res;
}

// Step 2: check WSOP's statement, spend it, open a staff session.
export async function POST(req: Request) {
  const [nonce, nextB64] = ((await cookies()).get(SSO_COOKIE)?.value ?? "").split(".");
  if (!nonce) return back(req, "That sign-in had expired. Start again.");
  const next = safeNext(nextB64 ? Buffer.from(nextB64, "base64url").toString("utf8") : "/");
  const form = await req.formData().catch(() => null);
  try {
    const claims = verifyAssertion(String(form?.get("assertion") ?? ""), { keys: parseKeys(process.env.WSOP_SSO_KEYS), nonce });
    if (!(await store().spend("sso:" + claims.jti, claims.expiresAt.getTime()))) throw new SsoError("That sign-on statement has already been used. Start again.");
    await startStaffSession(claims);
    const res = NextResponse.redirect(new URL(next, req.url), { status: 303 });
    res.cookies.set(SSO_COOKIE, "", { path: "/sso/wsop", maxAge: 0, secure: true, sameSite: "none", httpOnly: true });
    return res;
  } catch (e) {
    return back(req, e instanceof Error ? e.message : "Sign-in failed.");
  }
}

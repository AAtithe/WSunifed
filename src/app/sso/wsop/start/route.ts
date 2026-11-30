import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { safeNext } from "@/lib/wsop-sso";

const SSO_COOKIE = "wsone_sso";
const wsopUrl = () => (process.env.WSOP_URL || "https://operations.williamsstanley.co").replace(/\/$/, "");

// Step 1 of WSOP sign-on: a nonce, remembered with where to go next, then off to WSOP,
// which posts a signed statement back to /sso/wsop. SameSite=None because that post
// comes from WSOP's origin. The deal room does exactly this with app=dealroom.
export async function GET(req: Request) {
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  const nonce = randomBytes(18).toString("base64url");
  const res = NextResponse.redirect(`${wsopUrl()}/sso?app=wsone&nonce=${nonce}`, { status: 303 });
  res.cookies.set(SSO_COOKIE, `${nonce}.${Buffer.from(next).toString("base64url")}`, { httpOnly: true, secure: true, sameSite: "none", path: "/sso/wsop", maxAge: 300 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

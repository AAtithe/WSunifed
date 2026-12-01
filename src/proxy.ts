import { NextResponse, type NextRequest } from "next/server";

// Anyone without a session cookie goes to sign-in. The cookie's signature and the
// person's access are checked on the server for every page (requireUser); this only
// saves a round trip for the obvious case.
const OPEN = ["/login", "/auth/", "/sso/", "/logout", "/brand/", "/_next/", "/favicon", "/approve/", "/api/cron/"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (OPEN.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!req.cookies.get("wsone_session")) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|brand/).*)"] };

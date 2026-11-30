import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { newId, seal, spend, unseal } from "./session";
import { capsFor, findPerson, type Capability, type Role } from "./directory";

export const SESSION_COOKIE = "wsone_session";
const SESSION_HOURS = 12;
const LINK_MINUTES = 20;

export interface CurrentUser {
  email: string;
  name: string;
  side: "CLIENT" | "WS";
  role: Role;
  orgId: string;
  sites: string[] | null;
  caps: Set<Capability>;
  staffAccess?: "read" | "write";
}

interface SessionClaims {
  sid: string;
  email: string;
  name: string;
  side: "CLIENT" | "WS";
  staffAccess?: "read" | "write";
  exp: number;
}

interface LinkClaims {
  ref: string;
  email: string;
  next: string | null;
  exp: number;
}

export const isDemo = () => process.env.WS_ONE_DEMO !== "false";

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const claims = unseal<SessionClaims>((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims || claims.exp < Date.now()) return null;
  if (claims.side === "WS") {
    // Staff see the client they are serving. Until client selection lands, that is the demo group.
    return {
      email: claims.email, name: claims.name, side: "WS", role: "finance", orgId: "hvg", sites: null,
      caps: capsFor(claims.staffAccess === "write" ? "finance" : "board"), staffAccess: claims.staffAccess,
    };
  }
  const person = findPerson(claims.email);
  if (!person) return null; // removed from the directory: the session ends with it
  return { email: person.email, name: person.name, side: "CLIENT", role: person.role, orgId: person.orgId, sites: person.sites ?? null, caps: capsFor(person.role) };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireCap(cap: Capability): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.caps.has(cap)) redirect("/?closed=" + encodeURIComponent(cap));
  return user;
}

// Magic link. Only made for someone in the directory; the caller answers the same either way.
export function createLoginLink(email: string, next?: string): string | null {
  const person = findPerson(email);
  if (!person) return null;
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  return seal<LinkClaims>({ ref: newId(), email: person.email, next: safe, exp: Date.now() + LINK_MINUTES * 60_000 });
}

export function consumeLoginLink(token: string): { email: string; next: string | null } | null {
  const claims = unseal<LinkClaims>(token);
  if (!claims || claims.exp < Date.now()) return null;
  if (!spend("link:" + claims.ref, claims.exp)) return null; // single use
  return findPerson(claims.email) ? { email: claims.email, next: claims.next } : null;
}

async function setSession(claims: Omit<SessionClaims, "sid" | "exp">) {
  const exp = Date.now() + SESSION_HOURS * 3_600_000;
  (await cookies()).set(SESSION_COOKIE, seal<SessionClaims>({ ...claims, sid: newId(), exp }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(exp),
  });
}

export async function startClientSession(email: string) {
  const person = findPerson(email);
  if (!person) throw new Error("Unknown person");
  await setSession({ email: person.email, name: person.name, side: "CLIENT" });
}

export async function startStaffSession(c: { email: string; name: string; access: "read" | "write" }) {
  await setSession({ email: c.email, name: c.name, side: "WS", staffAccess: c.access });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

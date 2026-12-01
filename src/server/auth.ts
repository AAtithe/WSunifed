import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { newId, seal, unseal } from "./session";
import { capsFor, DECIDING, findPerson, type Capability, type Role } from "./directory";
import { ORGS, orgSpec } from "./orgs";
import { store } from "./store";

export const SESSION_COOKIE = "wsone_session";
export const ORG_COOKIE = "wsone_org";
const SESSION_HOURS = 12;
const LINK_MINUTES = 20;
const MFA_HOURS = 12;

export interface OrgChoice { id: string; name: string; role: Role }

export interface CurrentUser {
  email: string;
  name: string;
  side: "CLIENT" | "WS";
  role: Role;
  orgId: string;
  orgs: OrgChoice[];
  sites: string[] | null;
  caps: Set<Capability>;
  mfaVerified: boolean;
  staffAccess?: "read" | "write";
}

interface SessionClaims { sid: string; email: string; name: string; side: "CLIENT" | "WS"; staffAccess?: "read" | "write"; mfa?: number; exp: number }
interface LinkClaims { ref: string; email: string; next: string | null; exp: number }

export const isDemo = () => process.env.WS_ONE_DEMO !== "false";
// On by default for real clients; off in demonstration mode unless asked for.
export const mfaRequired = () => (process.env.WS_ONE_REQUIRE_MFA ? process.env.WS_ONE_REQUIRE_MFA === "true" : !isDemo());

const claimsNow = cache(async () => {
  const c = unseal<SessionClaims>((await cookies()).get(SESSION_COOKIE)?.value);
  return c && c.exp > Date.now() ? c : null;
});

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const claims = await claimsNow();
  if (!claims) return null;
  const want = (await cookies()).get(ORG_COOKIE)?.value;
  const mfaVerified = Boolean(claims.mfa && claims.mfa > Date.now() - MFA_HOURS * 3_600_000);

  if (claims.side === "WS") {
    // Staff see the client they are serving, as the client sees it, and decide nothing there.
    const role: Role = claims.staffAccess === "write" ? "finance" : "board";
    const orgs = ORGS.map((o) => ({ id: o.id, name: o.name, role }));
    const orgId = orgs.find((o) => o.id === want)?.id ?? orgs[0].id;
    return { email: claims.email, name: claims.name, side: "WS", role, orgId, orgs, sites: null, caps: capsFor(role), mfaVerified, staffAccess: claims.staffAccess };
  }
  const person = findPerson(claims.email);
  if (!person || !person.memberships.length) return null; // removed from the directory: the session ends with it
  const m = person.memberships.find((x) => x.orgId === want) ?? person.memberships[0];
  const orgs = person.memberships.map((x) => ({ id: x.orgId, name: orgSpec(x.orgId)?.name ?? x.orgId, role: x.role }));
  return { email: person.email, name: person.name, side: "CLIENT", role: m.role, orgId: m.orgId, orgs, sites: m.sites ?? null, caps: capsFor(m.role), mfaVerified };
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

// May this person make this decision now? Returns the reason if not, in words for the screen.
export function refuseDecision(user: CurrentUser, cap: Capability): string | null {
  if (user.side === "WS") return "Staff see the client's view here. Decisions are the client's to make.";
  if (!user.caps.has(cap)) return "Your role cannot make this decision. Your owner can change roles in People and access.";
  if (mfaRequired() && DECIDING.includes(cap) && !user.mfaVerified) return "Confirm it is you first: enter the code from your authenticator in Security.";
  return null;
}

export async function createLoginLink(email: string, next?: string): Promise<string | null> {
  const person = findPerson(email);
  if (!person) return null;
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  return seal<LinkClaims>({ ref: newId(), email: person.email, next: safe, exp: Date.now() + LINK_MINUTES * 60_000 });
}

export async function consumeLoginLink(token: string): Promise<{ email: string; next: string | null } | null> {
  const claims = unseal<LinkClaims>(token);
  if (!claims || claims.exp < Date.now()) return null;
  if (!(await store().spend("link:" + claims.ref, claims.exp))) return null; // single use
  return findPerson(claims.email) ? { email: claims.email, next: claims.next } : null;
}

async function setSession(claims: Omit<SessionClaims, "sid" | "exp">, exp = Date.now() + SESSION_HOURS * 3_600_000) {
  (await cookies()).set(SESSION_COOKIE, seal<SessionClaims>({ ...claims, sid: newId(), exp }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(exp),
  });
}

export async function startClientSession(email: string, how: "link" | "demo" = "link") {
  const person = findPerson(email);
  if (!person) throw new Error("Unknown person");
  await setSession({ email: person.email, name: person.name, side: "CLIENT" });
  for (const m of person.memberships) await store().append({ orgId: m.orgId, kind: "signin", data: { how }, actor: { email: person.email, name: person.name } });
}

export async function startStaffSession(c: { email: string; name: string; access: "read" | "write" }) {
  await setSession({ email: c.email, name: c.name, side: "WS", staffAccess: c.access });
  await store().append({ orgId: null, kind: "signin", data: { how: "wsop", access: c.access }, actor: { email: c.email, name: c.name } });
}

// Marks this session as confirmed with the authenticator, keeping its expiry.
export async function markMfaVerified() {
  const c = await claimsNow();
  if (!c) return;
  await setSession({ email: c.email, name: c.name, side: c.side, staffAccess: c.staffAccess, mfa: Date.now() }, c.exp);
}

export async function chooseOrg(orgId: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user || !user.orgs.some((o) => o.id === orgId)) return false;
  (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  return true;
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(ORG_COOKIE);
}

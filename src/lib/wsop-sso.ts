// Checks a WSOP sign-on statement. WSOP signs; WS One only verifies.
// Ported from WilliamsStanleyCo/wsdealroom src/lib/wsop/sso.ts (docs/wsop-integration.md
// section 1 is the contract). The audience is "wsone". Pure apart from the crypto, so the
// tests drive it with a key pair they make themselves.
import { createPublicKey, verify, type KeyObject } from "node:crypto";

export const ISSUER = "cip";
export const AUDIENCE = "wsone";
export const SKEW_SECONDS = 30;
export const FIRM_DOMAINS = ["williamsstanley.co"];

export type Access = "read" | "write";

export interface WsopClaims {
  email: string;
  name: string;
  access: Access;
  jti: string;
  expiresAt: Date;
}

export class SsoError extends Error {}

export function parseKeys(raw: string | undefined): Map<string, KeyObject> {
  const keys = new Map<string, KeyObject>();
  for (const part of String(raw ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
    const eq = part.indexOf("=");
    if (eq < 1) continue;
    try {
      const key = createPublicKey({ key: Buffer.from(part.slice(eq + 1).trim(), "base64"), format: "der", type: "spki" });
      if (key.asymmetricKeyType === "ed25519") keys.set(part.slice(0, eq).trim(), key);
    } catch {
      // An unreadable key is a key that is not there.
    }
  }
  return keys;
}

export const validNonce = (n: unknown): n is string => typeof n === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(n);

export function isFirmEmail(email: string, domains = FIRM_DOMAINS): boolean {
  const at = email.lastIndexOf("@");
  return at > 0 && domains.includes(email.slice(at + 1).toLowerCase());
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

export function verifyAssertion(assertion: string, opts: { keys: Map<string, KeyObject>; nonce: string; now?: number }): WsopClaims {
  if (opts.keys.size === 0) throw new SsoError("Sign-on from WSOP is not set up here.");
  const parts = String(assertion ?? "").split(".");
  if (parts.length !== 3) throw new SsoError("That sign-on statement is not readable.");
  let header: { alg?: string; kid?: string };
  let claims: Record<string, unknown>;
  try {
    header = decode(parts[0]);
    claims = decode(parts[1]);
  } catch {
    throw new SsoError("That sign-on statement is not readable.");
  }
  if (header.alg !== "EdDSA") throw new SsoError("That sign-on statement is not signed the way WSOP signs.");
  const key = opts.keys.get(String(header.kid ?? "k1"));
  if (!key) throw new SsoError("That sign-on statement was signed with a key WS One does not hold.");
  if (!verify(null, Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], "base64url")))
    throw new SsoError("That sign-on statement's signature does not check out.");

  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (claims.iss !== ISSUER) throw new SsoError("That sign-on statement is not from WSOP.");
  if (claims.aud !== AUDIENCE) throw new SsoError("That sign-on statement is for another app.");
  if (typeof claims.exp !== "number" || claims.exp + SKEW_SECONDS < now) throw new SsoError("That sign-on statement has expired. Try again from WSOP.");
  if (typeof claims.iat === "number" && claims.iat - SKEW_SECONDS > now) throw new SsoError("That sign-on statement is dated in the future.");
  if (!validNonce(opts.nonce) || claims.nonce !== opts.nonce) throw new SsoError("That sign-on statement was made for another sign-in attempt. Start again.");
  if (typeof claims.jti !== "string" || claims.jti.length < 8) throw new SsoError("That sign-on statement has no reference.");
  const email = String(claims.sub ?? "").trim().toLowerCase();
  if (!isFirmEmail(email)) throw new SsoError("Only a Williams, Stanley & Co address can sign in this way.");
  if (claims.access !== "read" && claims.access !== "write") throw new SsoError("Your WSOP account has no client access, so WS One is closed to it. Access is set on the WSOP Admin screen.");

  return { email, name: String(claims.name ?? "").trim() || email, access: claims.access, jti: claims.jti, expiresAt: new Date((claims.exp + SKEW_SECONDS) * 1000) };
}

export function safeNext(next: unknown, fallback = "/"): string {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : fallback;
}

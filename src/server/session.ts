import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Signed, self-contained tokens: a sign-in link and a session are each
// base64url(JSON payload) + "." + HMAC-SHA256 under WS_ONE_SECRET.
// The raw secret never leaves the server; a token edited in transit fails the MAC.
// Fails closed: with no secret in production nothing can be signed or read.

function secret(): Buffer {
  const s = process.env.WS_ONE_SECRET;
  if (s && s.length >= 32) return Buffer.from(s);
  if (process.env.NODE_ENV === "production") throw new Error("WS_ONE_SECRET must be set (32 characters or more).");
  return Buffer.from("ws-one-development-secret-not-for-production-use");
}

const mac = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function seal<T extends object>(payload: T): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function unseal<T>(token: string | undefined | null): T | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(mac(body));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export const newId = (bytes = 18) => randomBytes(bytes).toString("base64url");

// Single-use references (sign-in links, WSOP statements). Held in memory for this
// instance: correct on one server and in development. On Vercel with several
// instances this moves to Postgres (a table keyed by the reference with its expiry),
// the same way the deal room records ssoJti.
const spent = new Map<string, number>();
export function spend(ref: string, expiresAt: number): boolean {
  const now = Date.now();
  for (const [k, exp] of spent) if (exp < now) spent.delete(k);
  if (spent.has(ref)) return false;
  spent.set(ref, expiresAt);
  return true;
}

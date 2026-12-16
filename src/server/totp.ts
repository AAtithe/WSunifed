import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Authenticator codes (RFC 6238: SHA-1, 6 digits, 30-second steps), the form every
// authenticator app reads, and what Signal asks for. Secrets are sealed at rest with
// AES-256-GCM under a key derived from WS_ONE_SECRET; recovery codes are kept as hashes.

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function unbase32(s: string): Buffer {
  let bits = 0, value = 0; const out: number[] = [];
  for (const c of s.replace(/=+$/, "").toUpperCase()) {
    const i = B32.indexOf(c); if (i < 0) throw new Error("Not base32");
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newSecret = () => base32(randomBytes(20));

export function codeAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// Accepts the code for this step or one either side, for a phone clock a little out.
// Returns the step it matched, so a caller can refuse the same step twice.
export function verifyCode(secret: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) {
    const want = Buffer.from(codeAt(secret, s)), got = Buffer.from(code);
    if (timingSafeEqual(want, got)) return s;
  }
  return null;
}

export const otpauthUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent("WS One:" + email)}?secret=${secret}&issuer=${encodeURIComponent("WS One")}&algorithm=SHA1&digits=6&period=30`;

function key(): Buffer {
  const s = process.env.WS_ONE_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "ws-one-development-secret-not-for-production-use");
  if (!s) throw new Error("WS_ONE_SECRET must be set.");
  return createHash("sha256").update("wsone-mfa:" + s).digest();
}

export function sealSecret(secret: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(secret, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function openSecret(sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

export const hashRecovery = (code: string) => createHash("sha256").update("wsone-recovery:" + code.replace(/[\s-]/g, "").toUpperCase()).digest("hex");
export const newRecoveryCodes = () => Array.from({ length: 10 }, () => base32(randomBytes(5)).replace(/(.{4})/, "$1-"));

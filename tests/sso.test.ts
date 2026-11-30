import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { parseKeys, safeNext, verifyAssertion } from "@/lib/wsop-sso";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const keys = parseKeys("k1=" + publicKey.export({ format: "der", type: "spki" }).toString("base64"));
const nonce = "n".repeat(24);
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function statement(claims: Record<string, unknown>, header: object = { alg: "EdDSA", kid: "k1" }) {
  const body = `${b64(header)}.${b64(claims)}`;
  return `${body}.${sign(null, Buffer.from(body), privateKey).toString("base64url")}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { iss: "cip", aud: "wsone", sub: "s.bennett@williamsstanley.co", name: "Sophie Bennett", access: "write", nonce, jti: "abcdefgh12", exp: now + 60, iat: now };

describe("WSOP sign-on", () => {
  it("accepts a fresh statement for WS One", () => {
    expect(verifyAssertion(statement(good), { keys, nonce })).toMatchObject({ email: "s.bennett@williamsstanley.co", access: "write" });
  });
  it("refuses one made for the deal room", () => {
    expect(() => verifyAssertion(statement({ ...good, aud: "wsdealroom" }), { keys, nonce })).toThrow(/another app/);
  });
  it("refuses a client address", () => {
    expect(() => verifyAssertion(statement({ ...good, sub: "ceo@harbourvine.example" }), { keys, nonce })).toThrow(/Williams, Stanley/);
  });
  it("refuses a stale statement, a wrong nonce and a forged signature", () => {
    expect(() => verifyAssertion(statement({ ...good, exp: now - 120 }), { keys, nonce })).toThrow(/expired/);
    expect(() => verifyAssertion(statement(good), { keys, nonce: "x".repeat(24) })).toThrow(/another sign-in/);
    const s = statement(good).split(".");
    expect(() => verifyAssertion(`${s[0]}.${b64({ ...good, access: "write", sub: "t.stanley@williamsstanley.co" })}.${s[2]}`, { keys, nonce })).toThrow(/signature/);
  });
  it("only ever sends someone to a path on this site", () => {
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("/payroll")).toBe("/payroll");
  });
});

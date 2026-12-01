import { describe, expect, it } from "vitest";
import { base32, codeAt, hashRecovery, openSecret, sealSecret, unbase32, verifyCode } from "@/server/totp";

// RFC 6238 appendix B, SHA-1: secret "12345678901234567890".
const RFC = base32(Buffer.from("12345678901234567890"));

describe("authenticator codes", () => {
  it("match the RFC 6238 test vectors", () => {
    expect(codeAt(RFC, Math.floor(59 / 30))).toBe("287082");
    expect(codeAt(RFC, Math.floor(1111111109 / 30))).toBe("081804");
    expect(codeAt(RFC, Math.floor(1234567890 / 30))).toBe("005924");
  });
  it("accept a code a step either side and refuse one further out", () => {
    const now = 1_234_567_890_000;
    expect(verifyCode(RFC, codeAt(RFC, Math.floor(now / 30_000) - 1), now)).not.toBeNull();
    expect(verifyCode(RFC, codeAt(RFC, Math.floor(now / 30_000) - 3), now)).toBeNull();
    expect(verifyCode(RFC, "12345", now)).toBeNull();
  });
  it("round-trips base32 and the sealed secret", () => {
    expect(unbase32(RFC).toString()).toBe("12345678901234567890");
    const sealed = sealSecret(RFC);
    expect(sealed).not.toContain(RFC);
    expect(openSecret(sealed)).toBe(RFC);
  });
  it("treats a recovery code the same however it is typed", () => {
    expect(hashRecovery("abcd-efgh")).toBe(hashRecovery("ABCDEFGH"));
  });
});

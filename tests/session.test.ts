import { describe, expect, it } from "vitest";
import { seal, unseal } from "@/server/session";

describe("signed tokens", () => {
  it("reads back what it sealed", () => {
    expect(unseal<{ a: number }>(seal({ a: 1 }))).toEqual({ a: 1 });
  });
  it("refuses an edited token", () => {
    const [, mac] = seal({ email: "board@harbourvine.example" }).split(".");
    const forged = Buffer.from(JSON.stringify({ email: "ceo@harbourvine.example" })).toString("base64url") + "." + mac;
    expect(unseal(forged)).toBeNull();
    expect(unseal("nonsense")).toBeNull();
  });
});

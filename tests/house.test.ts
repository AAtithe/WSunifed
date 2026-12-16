import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";

const house = createRequire(import.meta.url)("../src/app/house.cjs");

describe("house style", () => {
  it("the stylesheet is the house's own copy, unedited", () => {
    expect(house.check(readFileSync("src/app/ws-house.css", "utf8")).version).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("WS One's own rules hold every colour in a token", () => {
    const css = readFileSync("src/app/one.css", "utf8");
    const body = css.replace(/:root\{[^}]*\}/, "");
    expect((body.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).filter((h) => !/^#f{3}(f{3})?$/i.test(h))).toEqual([]); // white aside, as the house allows
  });
  it("the logos are all here", () => {
    expect(readdirSync("public/brand")).toEqual(expect.arrayContaining(["ws-wordmark.svg", "ws-wordmark-reversed.svg", "ws-monogram.svg", "ws-monogram-reversed.svg", "ws-icon-256.png"]));
  });
});

describe("WS One's own database", () => {
  it("is never the shared DATABASE_URL", () => {
    const src = readFileSync("src/server/store/index.ts", "utf8") + readFileSync("db/migrate.ts", "utf8");
    expect(src).not.toMatch(/process\.env\.DATABASE_URL\b/);
  });
});

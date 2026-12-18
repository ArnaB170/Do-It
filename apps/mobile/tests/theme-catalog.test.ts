import { describe, expect, it } from "vitest";
import { isThemeId, registerRemoteThemeIds } from "@do-it/data";
import { mergeThemeChoices, parseRemoteThemeCatalog } from "../src/lib/theme-catalog-plan";

describe("remote theme catalog", () => {
  it("parses valid entries, strips invalid slugs/colors, and deduplicates", () => {
    const parsed = parseRemoteThemeCatalog({
      themes: [
        { id: "luffy-gear5", name: "Luffy Gear 5", blurb: "Bounce!", background: "#141022", aspect: 1.5, colors: ["#fff", "bad"] },
        { id: "INVALID SLUG!", name: "Bad" },
        { id: "luffy-gear5", name: "Duplicate" },
        { id: "sanji-kitchen", name: "Sanji\nKitchen", background: "not-hex", aspect: 99 },
      ],
    });
    expect(parsed).toEqual([
      { id: "luffy-gear5", name: "Luffy Gear 5", blurb: "Bounce!", background: "#141022", aspect: 1.5, colors: ["#fff"] },
      { id: "sanji-kitchen", name: "Sanji Kitchen", blurb: undefined, background: "#0e0f11", aspect: 1.5 },
    ]);
  });

  it("merges remote themes onto built-in choices and registers remote IDs", () => {
    const merged = mergeThemeChoices(
      [{ id: "bonsai", name: "Bonsai" }],
      [{ id: "zoro-v2", name: "Zoro V2", background: "#121a21", aspect: 1.5 }],
    );
    expect(merged.map((m) => m.id)).toEqual(["bonsai", "zoro-v2"]);

    expect(isThemeId("nope")).toBe(false);
    registerRemoteThemeIds(["zoro-v2"]);
    expect(isThemeId("zoro-v2")).toBe(true);
    expect(isThemeId("still-unknown")).toBe(false);
  });
});

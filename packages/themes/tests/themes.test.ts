import { describe, expect, it } from "vitest";
import { validateTheme } from "@do-it/scene-core";
import { themeIds, themes } from "../index";

describe("theme configs", () => {
  it.each(themeIds)("%s validates with zero issues", (id) => {
    const r = validateTheme(themes[id]);
    expect(r.issues).toEqual([]);
    expect(r.usedFallback).toBe(false);
  });
});

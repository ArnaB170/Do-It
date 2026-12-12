// @do-it/data is shared with the Expo app: no React, Next.js, DOM or browser storage here.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("../src", import.meta.url).pathname;
describe("@do-it/data purity", () => {
  it.each(readdirSync(dir).filter((f) => f.endsWith(".ts")))("%s", (f) => {
    const code = readFileSync(`${dir}/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const specs = [...code.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    for (const s of specs) expect(s.startsWith(".") || s === "@supabase/supabase-js", `${f}: import "${s}"`).toBe(true);
    for (const g of ["window", "document", "localStorage", "navigator", "process.env"]) expect(new RegExp(`(?<![.\\w$])${g.replace(".", "\\.")}(?![\\w$])`).test(code), `${f} uses ${g}`).toBe(false);
  });
});

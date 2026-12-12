import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("renderer source", () => {
  it("never injects markup or evaluates strings", () => {
    const dir = join(process.cwd(), "lib/scene-renderer/");
    for (const f of readdirSync(dir).filter((x) => /\.(ts|tsx)$/.test(x))) {
      const code = readFileSync(dir + f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/);
      expect(code, f).not.toMatch(/\beval\s*\(|new\s+Function\b|\bFunction\s*\(/);
    }
  });
});

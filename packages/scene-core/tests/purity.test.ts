/**
 * scene-core must stay platform-independent so it can run under React Native / Expo and on a
 * server. This test fails if any source file imports React, React Native, Next, GSAP, a DOM or
 * canvas library, or touches browser globals. (tsconfig.json also builds src with no DOM lib.)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// fileURLToPath instead of URL.pathname so paths with spaces (e.g. "ROG STRIX") work on Windows.
const SRC = fileURLToPath(new URL("../src", import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js|mjs)$/.test(f) ? [p] : [];
  });

const strip = (code: string) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, (m) => (m.length > 2 && /^["']/.test(m) ? m : '""')); // keep import specifiers, blank template text

const ALLOWED_PACKAGES = ["zod"];
const FORBIDDEN_GLOBALS = [
  "window", "document", "navigator", "location", "localStorage", "sessionStorage", "requestAnimationFrame",
  "cancelAnimationFrame", "getComputedStyle", "matchMedia", "ResizeObserver", "IntersectionObserver",
  "HTMLElement", "HTMLCanvasElement", "CanvasRenderingContext2D", "OffscreenCanvas", "SVGElement", "Element",
  "Image", "devicePixelRatio", "performance", "setTimeout", "setInterval", "fetch", "process", "require",
];

describe("scene-core purity", () => {
  const all = files(SRC);

  it("has source files", () => expect(all.length).toBeGreaterThan(5));

  it.each(all.map((f) => [f.slice(SRC.length + 1), f]))("%s imports only relative modules and %s", (_name, file) => {
    const code = strip(readFileSync(file, "utf8"));
    const specs = [...code.matchAll(/(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    for (const spec of specs) {
      const ok = spec.startsWith(".") || ALLOWED_PACKAGES.includes(spec) || ALLOWED_PACKAGES.some((p) => spec.startsWith(p + "/"));
      expect(ok, `${file}: import "${spec}" is not allowed in scene-core (only relative imports and ${ALLOWED_PACKAGES.join(", ")})`).toBe(true);
      expect(spec, file).not.toMatch(/^(react|react-dom|react-native|next|gsap|expo|canvas|jsdom)(\/|$)/);
    }
  });

  it.each(all.map((f) => [f.slice(SRC.length + 1), f]))("%s uses no browser/DOM/canvas globals", (_name, file) => {
    const code = strip(readFileSync(file, "utf8"));
    for (const g of FORBIDDEN_GLOBALS) {
      // a bare identifier use, not a property (x.window) or object key (window:)
      const re = new RegExp(`(?<![.\\w$])${g}(?![\\w$])(?!\\s*:)`);
      expect(re.test(code), `${file} uses "${g}"`).toBe(false);
    }
  });
});

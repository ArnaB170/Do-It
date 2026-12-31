import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkExpr, checkInterpolated, evalExpr, interp, num, MAX_EXPR_DEPTH } from "../src/expr";
import { validateTheme } from "../src/validate";

const MALICIOUS = [
  "constructor.constructor('alert(1)')()",
  "constructor",
  "constructor(1)",
  "__proto__",
  "__proto__.polluted",
  "this",
  "window",
  "window.location",
  "globalThis",
  "document.cookie",
  "process.exit()",
  "require('fs')",
  "import('x')",
  "eval('1')",
  "Function('return 1')()",
  "Math.random()",
  "toString()",
  "valueOf",
  "hasOwnProperty('w')",
  "w.constructor",
  "w['constructor']",
  "[].map",
  "'a'",
  '"a"',
  "`${1}`",
  "w=1",
  "w;1",
  "floor(1)(2)",
  "floor",
  "alert(1)",
  "\\u0063onstructor",
  "new Date()",
  "w => w",
  "{}",
  "x",
  "",
  "1 +",
  "min()",
  "pow(2)",
  "(".repeat(MAX_EXPR_DEPTH + 5) + "1" + ")".repeat(MAX_EXPR_DEPTH + 5),
  "1+".repeat(130) + "1",
];

describe("expression evaluator", () => {
  afterEach(() => vi.restoreAllMocks());

  it("evaluates documented syntax", () => {
    const v = { w: 10, h: 4, r: 0.5, cr2: 0.9, i: 2 };
    expect(evalExpr("w/2", v)).toBe(5);
    expect(evalExpr("h-16", v)).toBe(-12);
    expect(evalExpr("w%3 + (h*2)", v)).toBe(9);
    expect(evalExpr("r<0.3 ? 1 : (r>=0.5 && i==2 ? 2 : 3)", v)).toBe(2);
    expect(evalExpr("!0 + !5", v)).toBe(1);
    expect(evalExpr("lerp(0, 10, r) + clamp(w, 0, 3) + min(1,2,3) + max(1,2) + abs(-1) + ceil(0.2) + round(1.6) + sqrt(4) + pow(2,3)", v)).toBe(5 + 3 + 1 + 2 + 1 + 1 + 2 + 2 + 8);
    expect(evalExpr("sin(0) + cos(0) + floor(pi)", v)).toBe(4);
    expect(evalExpr("w/0", v)).toBe(0);
    expect(interp("${1+floor(cr2*3)}", v)).toBe("$3");
    expect(interp("M0 0 L{w} {h*0.5}", v)).toBe("M0 0 L10 2");
    expect(num("12.5", {})).toBe(12.5);
  });

  it.each(MALICIOUS)("rejects %j at validation", (src) => {
    expect(checkExpr(src)).not.toBeNull();
  });

  it("never executes anything and returns 0 for rejected input", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const g = globalThis as Record<string, unknown>;
    g.alert = vi.fn();
    for (const src of MALICIOUS) expect(evalExpr(src, { w: 1 })).toBe(0);
    expect(g.alert).not.toHaveBeenCalled();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    delete g.alert;
  });

  it("reads only own, numeric variables", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(evalExpr("w", Object.create({ w: 5 }))).toBe(0);
    expect(evalExpr("w", { w: "5" as unknown as number })).toBe(0);
    expect(evalExpr("w", { w: Infinity })).toBe(0);
  });

  it("validates {expr} interpolation", () => {
    expect(checkInterpolated("M0 0 L{w} {h*0.5}")).toBeNull();
    expect(checkInterpolated("{constructor}")).not.toBeNull();
    expect(checkInterpolated("{w")).not.toBeNull();
    expect(checkInterpolated("{{w}}")).not.toBeNull();
  });

  it("drops a layer that contains a malicious expression (validation error)", () => {
    const base = { meta: { name: "t", palette: ["#000000"] } };
    const cases: Record<string, unknown>[] = [
      { id: "a", kind: "shape", nodes: [{ type: "circle", r: "constructor.constructor('alert(1)')()" }] },
      { id: "b", kind: "shape", nodes: [{ type: "rect", w: "window.location", h: 1 }] },
      { id: "c", kind: "shape", nodes: [{ type: "circle", r: 1, if: "this" }] },
      { id: "d", kind: "shape", nodes: [{ type: "path", d: "M0 0 L{__proto__} 0" }] },
      { id: "e", kind: "shape", nodes: [{ type: "path", d: "M0 0<script>alert(1)</script>" }] },
      { id: "f", kind: "shape", nodes: [{ type: "circle", r: 1, fill: "url(javascript:alert(1))" }] },
      { id: "g", kind: "shape", nodes: [{ type: "circle", r: 1, fill: "gradient:x) ; background:url(//evil)" }] },
      { id: "h", kind: "shape", nodes: [{ type: "polygon", points: "0,0 {alert(1)},0" }] },
    ];
    for (const layer of cases) {
      const r = validateTheme({ ...base, layers: [layer, { id: "ok", kind: "shape", nodes: [] }] });
      expect(r.usedFallback).toBe(false);
      expect(r.config.layers.map((l) => l.id)).toEqual(["ok"]);
      expect(r.issues.join("\n")).toMatch(/dropped/);
    }
  });

  it("rejects effect targets that could inject into DOM selectors", () => {
    const r = validateTheme({
      meta: { name: "t", palette: ["#000000"] },
      layers: [],
      onStepComplete: [{ type: "pulse", target: '"] , * , [x="' }, { type: "pulse", target: "scene" }],
    });
    expect(r.config.onStepComplete).toHaveLength(1);
  });

  it("engine source never uses eval / new Function / string timers", () => {
    const dir = fileURLToPath(new URL("../src", import.meta.url));
    for (const f of readdirSync(dir).filter((x) => /\.(ts|tsx)$/.test(x))) {
      const code = readFileSync(`${dir}/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/\beval\s*\(/);
      expect(code, f).not.toMatch(/new\s+Function\b/);
      expect(code, f).not.toMatch(/\bFunction\s*\(/);
      expect(code, f).not.toMatch(/set(Timeout|Interval)\s*\(\s*["'`]/);
      expect(code, f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/);
    }
  });
});

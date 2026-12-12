import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateTheme } from "@/lib/scene-engine/validate";
import { LIMITS } from "@/lib/scene-engine/limits";

const meta = { name: "t", palette: ["#000000"] };
const circle = { type: "circle", r: 1 };

describe("resource limits", () => {
  it("clamps oversized numbers and lists with a warning instead of rejecting", () => {
    const r = validateTheme({
      meta: { ...meta, name: "x".repeat(100), description: "d".repeat(1000) },
      layers: [
        ...Array.from({ length: 60 }, (_, i) => ({ id: `l${i}`, kind: "shape", nodes: [] })),
      ],
    });
    expect(r.usedFallback).toBe(false);
    expect(r.config.layers).toHaveLength(LIMITS.layers);
    expect(r.config.meta.name).toHaveLength(LIMITS.themeName);
    expect(r.config.meta.description).toHaveLength(LIMITS.description);
    expect(r.issues.some((i) => /layers: 60 items exceeds the limit, truncated to 40/.test(i))).toBe(true);
  });

  it("clamps per-layer values", () => {
    const r = validateTheme({
      meta,
      layers: [
        { id: "s", kind: "shape", nodes: [{ ...circle, repeat: { count: 5000 }, enter: { type: "pop", duration: 99 }, visibleWhen: "always" }] },
        {
          id: "p",
          kind: "perStepElement",
          layout: { type: "path", points: [[0, 0], [10, 0]] },
          count: { min: 0, max: 500 },
          element: { nodes: Array.from({ length: 100 }, () => circle), cells: { arrange: { type: "scatter", center: [0, 0], radius: [5, 5], count: 9999 }, on: [circle] } },
        },
        { id: "boom", kind: "particles", emitter: { colors: ["#fff"], count: 100000, life: [1, 999] }, continuous: { rate: 1000, when: "always", area: [0, 0, 10, 10] } },
        { id: "i", kind: "idle", target: "x", motion: "sway", period: 999 },
      ],
      finale: { duration: 60, effects: [{ type: "pulse", duration: 100, delay: 100 }, { type: "particles", emitter: "boom", repeat: 999 }] },
    });
    expect(r.usedFallback).toBe(false);
    const [s, p, boom, idle] = r.config.layers as any[];
    expect(s.nodes[0].repeat.count).toBe(LIMITS.repeatCount);
    expect(s.nodes[0].enter.duration).toBe(LIMITS.enterDuration);
    expect(p.count.max).toBe(LIMITS.slots);
    expect(p.element.nodes).toHaveLength(LIMITS.elementNodes);
    expect(p.element.cells.arrange.count).toBe(LIMITS.cellArrangeCount);
    expect(boom.emitter.count).toBe(LIMITS.particlesPerBurst);
    expect(boom.emitter.life[1]).toBe(LIMITS.particleLife);
    expect(boom.continuous.rate).toBe(LIMITS.continuousRate);
    expect(idle.period).toBe(LIMITS.idlePeriod);
    expect(r.config.finale.duration).toBe(LIMITS.finaleDuration);
    expect(r.config.finale.effects[0]).toMatchObject({ duration: LIMITS.effectDuration, delay: LIMITS.effectDelay });
    expect(r.config.finale.effects[1]).toMatchObject({ repeat: LIMITS.effectRepeat });
    expect(r.issues.filter((i) => /clamped|truncated/.test(i)).length).toBeGreaterThanOrEqual(12);
  });

  it("rejects (does not truncate) oversized path data and expressions", () => {
    const r = validateTheme({
      meta,
      layers: [
        { id: "a", kind: "shape", nodes: [{ type: "path", d: "M0 0 " + "L1 1 ".repeat(3000) }] },
        { id: "b", kind: "shape", nodes: [{ type: "circle", r: "1+".repeat(200) + "1" }] },
        { id: "ok", kind: "shape", nodes: [circle] },
      ],
    });
    expect(r.config.layers.map((l) => l.id)).toEqual(["ok"]);
  });

  it("prunes nesting deeper than the limit", () => {
    let node: any = circle;
    for (let i = 0; i < 30; i++) node = { type: "group", children: [node] };
    const r = validateTheme({ meta, layers: [{ id: "deep", kind: "shape", nodes: [node] }] });
    expect(r.config.layers).toHaveLength(1);
    expect(r.issues.join()).toMatch(/nested deeper/);
  });

  it("breaks onDeath loops", () => {
    const r = validateTheme({
      meta,
      layers: [
        { id: "a", kind: "particles", emitter: { colors: ["#fff"], onDeath: "b" } },
        { id: "b", kind: "particles", emitter: { colors: ["#fff"], onDeath: "a" } },
      ],
    });
    expect(r.issues.join()).toMatch(/loops back/);
    const deaths = r.config.layers.map((l: any) => l.emitter.onDeath).filter(Boolean);
    expect(deaths.length).toBeLessThan(2);
  });

  it("does not let __proto__ keys pollute prototypes", () => {
    const r = validateTheme(JSON.parse('{"__proto__":{"polluted":1},"meta":{"name":"t","palette":["#000000"],"__proto__":{"x":1}},"layers":[]}'));
    expect(({} as any).polluted).toBeUndefined();
    expect(({} as any).x).toBeUndefined();
    expect(r.config).toBeDefined();
  });

  it("falls back gracefully on garbage", () => {
    for (const bad of [null, 42, "x", [], { meta: 5 }, { meta, layers: "nope" }]) {
      const r = validateTheme(bad);
      expect(r.config.layers).toBeDefined();
    }
  });

  it("all demo themes validate with zero issues", () => {
    for (const f of ["bonsai", "night-skyline", "potion-jar"]) {
      const r = validateTheme(JSON.parse(readFileSync(`themes/${f}.json`, "utf8")));
      expect(r.issues, f).toEqual([]);
      expect(r.usedFallback).toBe(false);
    }
  });
});

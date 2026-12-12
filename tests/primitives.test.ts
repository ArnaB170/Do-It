import { describe, expect, it } from "vitest";
import { validateTheme } from "@/lib/scene-engine/validate";
import { buildSlotLayers } from "@/lib/scene-engine/slots";
import { LIMITS } from "@/lib/scene-engine/limits";

const meta = { name: "t", palette: ["#000000"] };
const fill = { id: "liquid", kind: "fill", mode: "liquid", direction: "up", bounds: [0, 0, 100, 100], wave: {}, slosh: { interactive: true }, tints: [{ paint: "#ffffff", opacity: 0.3, visibleWhen: { progress: [0.5, 1] } }, { stroke: "#ffffff", strokeWidth: 1 }] };

describe("generic primitives added for Potion Jar", () => {
  it("path layout 'cumulative' spacing follows step weights", () => {
    const r = validateTheme({
      meta,
      layers: [{ id: "m", kind: "perStepElement", layout: { type: "path", points: [[0, 100], [0, 0]], smooth: false, spacing: "cumulative" }, distribute: "sequential", element: { nodes: [] } }],
    });
    expect(r.issues).toEqual([]);
    const slots = buildSlotLayers(r.config, [{ id: "a", label: "a", weight: 1 }, { id: "b", label: "b", weight: 3 }]).get("m")!.slots;
    expect(slots.map((s) => Math.round(s.transform.y))).toEqual([75, 0]); // 1/4 and 4/4 of the way up
  });

  it("accepts fill tints, interactive slosh, driven continuous rate, confine, idle when/jitter, scaleY bindings, follower ease", () => {
    const r = validateTheme({
      meta,
      layers: [
        fill,
        { id: "b", kind: "particles", emitter: { colors: ["#fff"], confine: { fill: "liquid" } }, continuous: { rate: { driver: "progress", range: [1, 999] }, when: "always", area: [0, 0, 100, 100] } },
        { id: "i", kind: "idle", target: "x", motion: "jitter", when: { pace: [-1, -0.2] } },
        { id: "t", kind: "timeReactive", nodes: [], bindings: [{ target: "x", prop: "scaleY", stops: [[0, 1], [1, 0.3]] }] },
        { id: "f", kind: "pathFollower", points: [[0, 0], [1, 1]], ease: "smooth", nodes: [{ type: "circle", r: 1 }] },
      ],
      onStepComplete: [{ type: "particles", emitter: "b", at: "fill", area: [0, 0, 100, 100] }],
    });
    expect(r.usedFallback).toBe(false);
    expect(r.config.layers).toHaveLength(5);
    const b = r.config.layers[1] as any;
    expect(b.continuous.rate.range[1]).toBe(LIMITS.continuousRate); // clamped
    expect(r.issues.filter((i) => !/clamped/.test(i))).toEqual([]);
  });

  it("removes confine that does not point at an upward fill", () => {
    const r = validateTheme({ meta, layers: [{ id: "b", kind: "particles", emitter: { colors: ["#fff"], confine: { fill: "nope" } } }] });
    expect((r.config.layers[0] as any).emitter.confine).toBeUndefined();
    expect(r.issues.join()).toMatch(/confine/);
  });
});

describe("generic primitives added for Constellation", () => {
  it("validates text placeholders", () => {
    const ok = validateTheme({ meta, layers: [{ id: "t", kind: "shape", nodes: [{ type: "text", text: "{{title|Your Constellation}}" }] }] });
    expect(ok.issues).toEqual([]);
    for (const text of ["{{constructor}}", "{w}", "{{title}", "<b>{{ x }}</b>"]) {
      const bad = validateTheme({ meta, layers: [{ id: "t", kind: "shape", nodes: [{ type: "text", text }] }] });
      expect(bad.config.layers, text).toHaveLength(0);
    }
  });

  it("drops a links layer that does not point at a perStepElement layer", () => {
    const r = validateTheme({ meta, layers: [{ id: "l", kind: "links", of: "nope", nodes: [{ type: "line", x1: 0, y1: 0, x2: "len", y2: 0 }] }] });
    expect(r.config.layers).toHaveLength(0);
    expect(r.issues.join()).toMatch(/links layer dropped/);
  });

  it("accepts ripple effects, draw enters and layer tag/origin", () => {
    const r = validateTheme({
      meta,
      layers: [
        { id: "s", kind: "perStepElement", tag: "group1", origin: [10, 10], layout: { type: "scatter", area: [0, 0, 100, 100], keyBy: "step" }, element: { nodes: [{ type: "circle", r: 2, tag: "ripple" }] } },
        { id: "l", kind: "links", of: "s", tag: "group1", origin: [10, 10], nodes: [{ type: "line", x1: 0, y1: 0, x2: "len", y2: 0 }], enter: { type: "draw", delay: 0.4 } },
      ],
      onStepComplete: [{ type: "ripple" }],
      finale: { effects: [{ type: "pulse", target: "group1" }] },
    });
    expect(r.issues).toEqual([]);
    expect(r.config.layers).toHaveLength(2);
  });
});

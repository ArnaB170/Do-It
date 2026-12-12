import type { ThemeConfigInput } from "./schema";

/**
 * Used when a config is unusable (bad meta, not an object, render error).
 * It is itself a normal config, so it doubles as a minimal reference theme.
 */
export const FALLBACK_THEME: ThemeConfigInput = {
  version: 1,
  meta: {
    name: "Plain",
    description: "Fallback scene: a calm track that fills as steps are completed.",
    palette: ["#e8e4da", "#9aa39a", "#2a2e2c", "#c9a36a", "#f4efe3"],
    background: "#1d201f",
    viewBox: [480, 200],
    seed: 1,
  },
  defs: {
    gradients: [
      { id: "bg", type: "linear", x1: 0, y1: 0, x2: 0, y2: 1, stops: [{ offset: 0, color: "#262a28" }, { offset: 1, color: "#1b1e1d" }] },
      { id: "fill", type: "linear", x1: 0, y1: 0, x2: 1, y2: 0, stops: [{ offset: 0, color: "#9aa39a" }, { offset: 1, color: "#c9a36a" }] },
    ],
    filters: [],
  },
  layers: [
    { id: "bg", kind: "shape", nodes: [{ type: "rect", x: 0, y: 0, w: 480, h: 200, fill: "gradient:bg" }] },
    { id: "track", kind: "shape", nodes: [{ type: "rect", x: 40, y: 92, w: 400, h: 16, rx: 8, fill: "$2" }] },
    {
      id: "bar",
      kind: "fill",
      mode: "sweep",
      direction: "right",
      bounds: [40, 92, 400, 16],
      clip: [{ type: "rect", x: 40, y: 92, w: 400, h: 16, rx: 8 }],
      paint: "gradient:fill",
    },
    {
      id: "dots",
      kind: "perStepElement",
      layout: { type: "path", points: [[48, 100], [432, 100]], smooth: false, spacing: "ends" },
      count: { min: 0, max: 24 },
      element: {
        nodes: [
          { type: "circle", r: 5, fill: "$2", stroke: "$0", strokeWidth: 1.5, opacity: 0.6 },
          { type: "circle", r: 5, fill: "$4", visibleWhen: "done", enter: { type: "pop" } },
        ],
        hitArea: [{ type: "circle", r: 12, fill: "none" }],
      },
    },
    { id: "breathe", kind: "idle", target: "track", motion: "twinkle", min: 0.85, period: [3, 4] },
  ],
  onStepComplete: [{ type: "pulse", target: "element", scale: 1.5, duration: 0.35 }],
  finale: { duration: 1.5, effects: [{ type: "flash", color: "#f4efe3", peak: 0.15, duration: 0.8 }] },
};

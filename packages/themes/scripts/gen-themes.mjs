// Authoring aid: computes a few organic outlines (the bonsai trunk) and writes the two
// demo themes as plain JSON. The JSON files are the deliverable; the engine never runs this.
// Usage (from packages/themes): node scripts/gen-themes.mjs
import { writeFileSync } from "node:fs";

const r1 = (n) => Math.round(n * 10) / 10;

function catmull(pts, per = 14) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Tapered ribbon around a spine. width(t) gives full width at t in [0,1]. */
function ribbon(spine, width, offset = 0) {
  const pts = catmull(spine);
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const t = i / (pts.length - 1);
    const w = width(t) / 2;
    L.push([p[0] + nx * (w + offset), p[1] + ny * (w + offset)]);
    R.push([p[0] - nx * (w - offset), p[1] - ny * (w - offset)]);
  });
  const all = [...L, ...R.reverse()];
  return "M" + all.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(" L") + " Z";
}

function line(spine, offsetFn) {
  const pts = catmull(spine);
  return "M" + pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const o = offsetFn(i / (pts.length - 1));
    return `${r1(p[0] + (-dy / len) * o)} ${r1(p[1] + (dx / len) * o)}`;
  }).join(" L");
}

/* ======================================================================= */
/* Bonsai                                                                   */
/* ======================================================================= */

const spine = [[238, 250], [229, 224], [243, 194], [231, 163], [243, 133], [236, 106], [240, 88]];
const trunkW = (t) => 4.5 + 17 * Math.pow(1 - t, 1.25) + (t < 0.07 ? (0.07 - t) * 140 : 0);
const trunk = ribbon(spine, trunkW);
const trunkLight = line(spine.slice(0, 6), (t) => trunkW(t) * 0.28);
const trunkShade = line(spine.slice(0, 6), (t) => -trunkW(t) * 0.3);
const bark1 = line(spine.slice(0, 5), (t) => trunkW(t) * 0.05 + Math.sin(t * 12) * 1.2);

const flower = (fillA, fillB) => ({
  type: "group",
  children: [
    ...[0, 1, 2, 3, 4].map((k) => ({
      type: "circle",
      cx: r1(Math.cos((k / 5) * Math.PI * 2 - Math.PI / 2) * 2.3),
      cy: r1(Math.sin((k / 5) * Math.PI * 2 - Math.PI / 2) * 2.3),
      r: 2.2,
      fill: k % 2 ? fillB : fillA,
    })),
    { type: "circle", r: 1.1, fill: "$10" },
  ],
  transform: { scale: 1.3 },
});

const bonsai = {
  version: 1,
  meta: {
    name: "Bonsai",
    description: "A bonsai on a stone pot. Each step grows a branch with a foliage pad; the light moves from morning to dusk as the deadline nears; at 100% the tree blossoms.",
    palette: ["#f3ead8", "#8faa84", "#5c7a58", "#b8cc98", "#6b4a3a", "#3e2c24", "#b3ada2", "#77726a", "#f0b3bf", "#fbe2e6", "#e9b067", "#2c3546", "#d48f7c", "#fff5df", "#4f6a45"],
    background: "#e9e2d2",
    viewBox: [480, 320],
    seed: 7,
  },
  defs: {
    gradients: [
      { id: "skyMorning", type: "linear", stops: [{ offset: 0, color: "#c9dadd" }, { offset: 0.55, color: "#e8e6da" }, { offset: 1, color: "#f4ead6" }] },
      { id: "skyGolden", type: "linear", stops: [{ offset: 0, color: "#e3bb86" }, { offset: 0.6, color: "#f2d3a4" }, { offset: 1, color: "#f4cf9f" }] },
      { id: "skyDusk", type: "linear", stops: [{ offset: 0, color: "#262f41" }, { offset: 0.55, color: "#5d5266" }, { offset: 1, color: "#c98a78" }] },
      { id: "sunHalo", type: "radial", stops: [{ offset: 0, color: "#fff7e2", opacity: 0.85 }, { offset: 0.35, color: "#fff1d0", opacity: 0.35 }, { offset: 1, color: "#fff1d0", opacity: 0 }] },
      { id: "ridgeFar", type: "linear", stops: [{ offset: 0, color: "#c3cbc2" }, { offset: 1, color: "#dcdccf" }] },
      { id: "ridgeNear", type: "linear", stops: [{ offset: 0, color: "#a8b6a5" }, { offset: 1, color: "#c8cdbd" }] },
      { id: "slab", type: "linear", stops: [{ offset: 0, color: "#8a6a52" }, { offset: 1, color: "#5e4535" }] },
      { id: "potBody", type: "linear", x1: 0, y1: 0, x2: 1, y2: 0, stops: [{ offset: 0, color: "#b9b3a8" }, { offset: 0.45, color: "#9d978c" }, { offset: 1, color: "#6f6a62" }] },
      { id: "potRim", type: "linear", stops: [{ offset: 0, color: "#cfc9bd" }, { offset: 1, color: "#a29c91" }] },
      { id: "moss", type: "linear", stops: [{ offset: 0, color: "#8aa665" }, { offset: 1, color: "#56703f" }] },
      { id: "bark", type: "linear", x1: 0, y1: 0, x2: 1, y2: 0, stops: [{ offset: 0, color: "#86624d" }, { offset: 0.5, color: "#6b4a3a" }, { offset: 1, color: "#46322a" }] },
      { id: "branchBark", type: "linear", stops: [{ offset: 0, color: "#7d5a46" }, { offset: 1, color: "#4a352b" }] },
      { id: "padShade", type: "radial", cy: 0.35, stops: [{ offset: 0, color: "#6f8f62" }, { offset: 1, color: "#4b6643" }] },
      { id: "leafGlow", type: "radial", stops: [{ offset: 0, color: "#fff6d8", opacity: 0.9 }, { offset: 1, color: "#fff6d8", opacity: 0 }] },
      { id: "potShadow", type: "radial", stops: [{ offset: 0, color: "#2b211b", opacity: 0.35 }, { offset: 1, color: "#2b211b", opacity: 0 }] },
    ],
    filters: [],
  },
  layers: [
    { id: "skyDusk", kind: "shape", nodes: [{ type: "rect", x: 0, y: 0, w: 480, h: 320, fill: "gradient:skyDusk" }] },
    {
      id: "skyDay",
      kind: "timeReactive",
      nodes: [
        { type: "rect", tag: "golden", x: 0, y: 0, w: 480, h: 320, fill: "gradient:skyGolden" },
        { type: "rect", tag: "morning", x: 0, y: 0, w: 480, h: 320, fill: "gradient:skyMorning" },
      ],
      bindings: [
        { target: "golden", prop: "opacity", driver: "timeUsed", stops: [[0, 1], [0.62, 1], [0.9, 0]], duration: 0.8 },
        { target: "morning", prop: "opacity", driver: "timeUsed", stops: [[0, 1], [0.3, 1], [0.6, 0]], duration: 0.8 },
      ],
    },
    {
      id: "stars",
      kind: "shape",
      visibleWhen: { timeUsed: [0.8, 1] },
      enter: { type: "fade", duration: 1.2 },
      nodes: [{ type: "circle", tag: "star", repeat: { count: 34, seed: 3 }, cx: "rk*480", cy: "rk2*rk2*150+6", r: "0.45+rk3*0.8", fill: "#fff7e6", opacity: "0.35+rk3*0.5" }],
    },
    {
      id: "sun",
      kind: "pathFollower",
      driver: "timeUsed",
      points: [[64, 84], [170, 50], [300, 70], [400, 150], [436, 212]],
      duration: 1.1,
      nodes: [
        { type: "circle", r: 52, fill: "gradient:sunHalo", tag: "sunHalo" },
        { type: "circle", r: 13, fill: "#fff6dc", visibleWhen: { timeUsed: [0, 0.5] }, enter: { type: "fade", duration: 0.9 } },
        { type: "circle", r: 14, fill: "#ffd690", visibleWhen: { timeUsed: [0.45, 0.82] }, enter: { type: "fade", duration: 0.9 } },
        { type: "circle", r: 15, fill: "#f2a27f", visibleWhen: { timeUsed: [0.78, 1] }, enter: { type: "fade", duration: 0.9 } },
      ],
    },
    {
      id: "ridges",
      kind: "shape",
      nodes: [
        { type: "path", d: "M0 214 C60 196 96 204 140 192 C190 178 226 196 268 188 C320 178 356 168 410 182 C440 190 462 186 480 180 L480 320 L0 320 Z", fill: "gradient:ridgeFar" },
        { type: "path", d: "M0 236 C48 226 92 232 136 222 C182 212 206 226 252 224 C306 222 334 210 384 216 C424 221 452 214 480 210 L480 320 L0 320 Z", fill: "gradient:ridgeNear" },
        { type: "rect", x: 0, y: 252, w: 480, h: 68, fill: "#cfc6b3" },
        { type: "rect", x: 0, y: 252, w: 480, h: 1, fill: "#fff8ea", opacity: 0.35 },
      ],
    },
    {
      id: "groundShadow",
      kind: "timeReactive",
      nodes: [{ type: "ellipse", tag: "shadow", cx: 240, cy: 292, rx: 116, ry: 9, fill: "gradient:potShadow" }],
      bindings: [
        { target: "shadow", prop: "x", driver: "timeUsed", stops: [[0, 18], [0.5, 0], [1, -26]], duration: 1 },
        { target: "shadow", prop: "opacity", driver: "timeUsed", stops: [[0, 0.9], [0.6, 1], [1, 0.45]], duration: 1 },
      ],
    },
    {
      id: "slab",
      kind: "shape",
      nodes: [
        { type: "rect", x: 132, y: 284, w: 216, h: 10, rx: 2.5, fill: "gradient:slab" },
        { type: "rect", x: 132, y: 284, w: 216, h: 1.2, rx: 0.6, fill: "#c19a7c", opacity: 0.7 },
        { type: "rect", x: 146, y: 294, w: 10, h: 8, fill: "#4b372b" },
        { type: "rect", x: 324, y: 294, w: 10, h: 8, fill: "#4b372b" },
      ],
    },
    {
      id: "pot",
      kind: "shape",
      nodes: [
        { type: "rect", x: 186, y: 278, w: 14, h: 7, rx: 1.5, fill: "#6d685f" },
        { type: "rect", x: 280, y: 278, w: 14, h: 7, rx: 1.5, fill: "#5f5a52" },
        { type: "path", d: "M166 257 L314 257 L303 277 Q301 281 296 281 L184 281 Q179 281 177 277 Z", fill: "gradient:potBody" },
        { type: "path", d: "M172 266 L308 266", stroke: "#57534c", strokeWidth: 0.8, opacity: 0.35 },
        { type: "path", d: "M176 270 L304 270", stroke: "#e7e1d5", strokeWidth: 0.6, opacity: 0.25 },
        { type: "rect", x: 160, y: 250, w: 160, h: 8, rx: 3, fill: "gradient:potRim" },
        { type: "rect", x: 162, y: 250, w: 156, h: 1.2, rx: 0.6, fill: "#f2ede3", opacity: 0.7 },
        { type: "path", d: "M168 251 Q240 244 312 251 Z", fill: "#4a3a2e" },
      ],
    },
    {
      id: "trunk",
      kind: "shape",
      nodes: [
        { type: "path", d: "M226 251 C220 248 212 249 204 252 C214 246 222 244 230 245 Z", fill: "#5a3f32" },
        { type: "path", d: "M250 251 C258 247 268 248 276 251 C266 244 258 243 248 245 Z", fill: "#4c362b" },
        { type: "path", d: trunk, fill: "gradient:bark" },
        { type: "path", d: trunkLight, fill: "none", stroke: "#a98068", strokeWidth: 1.4, strokeLinecap: "round", opacity: 0.45 },
        { type: "path", d: trunkShade, fill: "none", stroke: "#2f211b", strokeWidth: 1.6, strokeLinecap: "round", opacity: 0.35 },
        { type: "path", d: bark1, fill: "none", stroke: "#3b2a22", strokeWidth: 0.7, strokeLinecap: "round", opacity: 0.4 },
      ],
    },
    {
      id: "mossMound",
      kind: "shape",
      nodes: [
        { type: "path", d: "M174 252 Q196 241 222 245 Q240 239 258 244 Q284 240 306 252 Z", fill: "gradient:moss" },
        { type: "circle", repeat: { count: 22, seed: 11 }, cx: "180+rk*120", cy: "250-rk2*5*(1-abs(rk-0.5)*1.6)", r: "0.8+rk3*1.3", fill: "${rk3<0.5?3:14}", opacity: 0.8 },
      ],
    },
    {
      id: "branches",
      kind: "perStepElement",
      layout: { type: "tree", spine, tRange: [0.1, 0.84], elevation: [4, 30], length: [96, 52], lengthJitter: 0.12, angleJitter: 6, trunkWidth: [22, 7], startSide: "left" },
      count: { min: 0, max: 14 },
      distribute: "sequential",
      element: {
        emitPoint: [88, -26],
        pivot: [0, 0],
        hitArea: [{ type: "ellipse", cx: 62, cy: -16, rx: 52, ry: 26 }],
        nodes: [
          { type: "ellipse", cx: 6, cy: -2, rx: 3.4, ry: 2.4, fill: "$3", stroke: "$14", strokeWidth: 0.6, visibleWhen: "undone", enter: { type: "pop", duration: 0.4 } },
          {
            type: "group",
            tag: "branch",
            origin: [0, 0],
            visibleWhen: "started",
            enter: { type: "grow", duration: 0.85 },
            children: [
              { type: "path", d: "M0 -5 C26 -6 52 -11 76 -18 C86 -21 94 -24 101 -27 L100 -24 C92 -20 84 -16 74 -13 C50 -6 26 0 0 5 Z", fill: "gradient:branchBark" },
              { type: "path", d: "M50 -10 C56 -16 62 -24 66 -33 L68 -32 C65 -23 60 -14 54 -8 Z", fill: "#5a4034" },
              { type: "path", d: "M2 -3 C30 -4 56 -10 92 -24", fill: "none", stroke: "#a07a62", strokeWidth: 0.8, opacity: 0.45, strokeLinecap: "round" },
            ],
          },
          {
            type: "group",
            transform: { x: 84, y: -27, rotate: "-rot" },
            children: [
              { type: "ellipse", tag: "glow", cx: 0, cy: -2, rx: 46, ry: 26, fill: "gradient:leafGlow" },
              {
                type: "group",
                visibleWhen: "started",
                enter: { type: "pop", duration: 0.55, delay: 0.32, from: 0.4 },
                origin: [0, 0],
                children: [
                  { type: "path", d: "M-34 4 C-36 -6 -24 -14 -12 -13 C-6 -20 8 -20 14 -14 C26 -15 36 -6 34 3 C30 9 -30 10 -34 4 Z", fill: "gradient:padShade" },
                  { type: "path", d: "M-26 -6 C-20 -12 -10 -12 -4 -10 C2 -15 12 -15 18 -10", fill: "none", stroke: "#a9c48d", strokeWidth: 1.6, strokeLinecap: "round", opacity: 0.5 },
                ],
              },
              {
                type: "group",
                visibleWhen: "finale",
                enter: { type: "pop", duration: 0.5, delay: "0.15+r*0.6" },
                origin: [0, -6],
                children: [
                  { ...flower("$8", "$9"), transform: { x: -16, y: -9, scale: 1.3 } },
                  { ...flower("$9", "$8"), transform: { x: 6, y: -15, scale: 1.15 } },
                  { ...flower("$8", "$9"), transform: { x: 22, y: -5, scale: 1.35 } },
                  { ...flower("$9", "$8"), transform: { x: -4, y: -2, scale: 1.1 } },
                  { ...flower("$8", "$9"), transform: { x: -28, y: 0, scale: 1.05 } },
                ],
              },
            ],
          },
        ],
        cells: {
          arrange: { type: "scatter", center: [0, -6], radius: [30, 10], count: 18, minDistance: 6 },
          transform: { x: 84, y: -27, rotate: "-rot" },
          on: [
            {
              type: "ellipse",
              tag: "leaf",
              rx: 5.6,
              ry: 2.7,
              fill: "${1+floor(cr2*3)}",
              transform: { x: "cx", y: "cy", rotate: "cr*56-28" },
            },
          ],
          order: "centerOut",
          stagger: 0.022,
          maxDuration: 0.45,
          delay: 0.42,
          enter: { type: "pop", duration: 0.45, from: 0.2 },
        },
      },
    },
    {
      id: "crown",
      kind: "shape",
      nodes: [
        {
          type: "group",
          tag: "crown",
          origin: [240, 92],
          children: [
            { type: "path", d: "M212 92 C210 82 222 74 232 76 C238 68 252 68 258 76 C268 76 274 84 270 92 C264 98 218 98 212 92 Z", fill: "gradient:padShade" },
            { type: "ellipse", tag: "leaf", repeat: { count: 16, seed: 21 }, rx: 5.2, ry: 2.6, fill: "${1+floor(rk3*3)}", transform: { x: "241+cos(rk*6.283)*sqrt(rk2)*24", y: "84+sin(rk*6.283)*sqrt(rk2)*8", rotate: "rk3*50-25" } },
            { type: "path", d: "M220 84 C226 78 234 78 238 80 C244 74 254 74 260 79", fill: "none", stroke: "#b5cd98", strokeWidth: 1.6, strokeLinecap: "round", opacity: 0.5 },
            {
              type: "group",
              visibleWhen: "finale",
              enter: { type: "pop", delay: 0.5 },
              origin: [240, 80],
              children: [
                { ...flower("$8", "$9"), transform: { x: 226, y: 80, scale: 1.3 } },
                { ...flower("$9", "$8"), transform: { x: 244, y: 74, scale: 1.45 } },
                { ...flower("$8", "$9"), transform: { x: 258, y: 84, scale: 1.3 } },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "warmWash",
      kind: "timeReactive",
      nodes: [{ type: "rect", tag: "wash", x: 0, y: 0, w: 480, h: 320, fill: "#f0a95e" }],
      bindings: [{ target: "wash", prop: "opacity", driver: "timeUsed", stops: [[0.3, 0], [0.66, 0.14], [0.9, 0.04]], duration: 0.8 }],
    },
    {
      id: "duskShade",
      kind: "timeReactive",
      nodes: [{ type: "rect", tag: "shade", x: 0, y: 0, w: 480, h: 320, fill: "#1f2533" }],
      bindings: [{ target: "shade", prop: "opacity", driver: "timeUsed", stops: [[0.6, 0], [0.85, 0.22], [1, 0.42]], duration: 0.8 }],
    },
    { id: "swayBranches", kind: "idle", target: "element-branches", motion: "sway", amplitude: 1.1, period: [4.5, 6.5] },
    { id: "swayCrown", kind: "idle", target: "crown", motion: "sway", amplitude: 0.8, period: [5, 7], origin: "bottom" },
    { id: "flutter", kind: "idle", target: "leaf", motion: "sway", amplitude: 7, period: [2.4, 3.8], sample: 0.35 },
    { id: "twinkle", kind: "idle", target: "star", motion: "twinkle", min: 0.25, period: [2, 4.5], sample: 0.7 },
    { id: "sunBreath", kind: "idle", target: "sunHalo", motion: "pulse", amplitude: 0.06, period: [5, 6] },
    {
      id: "leafBurst",
      kind: "particles",
      emitter: { shape: "leaf", colors: ["$1", "$2", "$3"], count: [9, 13], speed: [30, 85], spread: 360, gravity: 70, drag: 0.45, life: [0.9, 1.5], size: [4.5, 6.5], spin: [120, 380], wobble: 10 },
    },
    {
      id: "sparkle",
      kind: "particles",
      emitter: { shape: "star", colors: ["#fff6dc", "$10"], count: 7, speed: [12, 42], spread: 360, gravity: -8, drag: 0.4, life: [0.6, 1.1], size: [3, 5.5], sizeEnd: 0.3, spin: [20, 90], blend: "add" },
    },
    {
      id: "petals",
      kind: "particles",
      emitter: { shape: "petal", colors: ["$8", "$9", "#f6c7cf"], speed: [6, 18], angle: 90, spread: 50, gravity: 10, drag: 0.9, life: [5, 7.5], size: [4, 6], spin: [40, 160], wobble: 16, wobbleSpeed: 2.1, opacity: 0.95 },
      continuous: { rate: 5, when: "finale", area: [140, 50, 220, 40] },
    },
    {
      id: "petalBurst",
      kind: "particles",
      emitter: { shape: "petal", colors: ["$8", "$9", "#f6c7cf"], count: 40, speed: [40, 120], spread: 360, gravity: 26, drag: 0.35, life: [2, 3.6], size: [4, 6.5], spin: [60, 220], wobble: 18 },
    },
    {
      id: "motes",
      kind: "particles",
      emitter: { shape: "circle", colors: ["#fff6dc"], speed: [3, 8], angle: -90, spread: 70, gravity: -2, drag: 0.95, life: [5, 8], size: [1, 2], opacity: 0.55, wobble: 6, wobbleSpeed: 1.2 },
      continuous: { rate: 1.1, when: { timeUsed: [0, 0.75] }, area: [60, 60, 360, 190] },
    },
  ],
  onStepComplete: [
    { type: "particles", emitter: "leafBurst", at: "element", delay: 0.25 },
    { type: "particles", emitter: "sparkle", at: "element", delay: 0.35 },
    { type: "glow", target: "element", peak: 0.9, duration: 1.1, delay: 0.3 },
    { type: "pulse", target: "element", scale: 1.07, duration: 0.6, delay: 0.5 },
  ],
  onStepUndo: [{ type: "pulse", target: "element", scale: 0.94, duration: 0.4 }],
  milestones: [
    { at: 0.5, effects: [{ type: "particles", emitter: "sparkle", at: "point", point: [240, 120], count: 16 }, { type: "flash", color: "#fff6dc", peak: 0.08, duration: 0.9 }] },
  ],
  finale: {
    duration: 2.8,
    effects: [
      { type: "flash", color: "#fbe2e6", peak: 0.14, duration: 1.2 },
      { type: "pulse", target: "scene", scale: 1.015, duration: 0.9, delay: 0.1 },
      { type: "particles", emitter: "petalBurst", at: "point", point: [240, 130], delay: 0.35 },
      { type: "particles", emitter: "sparkle", at: "area", area: [150, 60, 180, 120], repeat: 6, interval: 0.25, delay: 0.5 },
    ],
  },
};

/* ======================================================================= */
/* Night Skyline                                                            */
/* ======================================================================= */

// distant skyline silhouette, generated once
let far = "M0 230";
{
  let x = 0, i = 0;
  const rnd = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  while (x < 480) {
    const w = 14 + rnd(i) * 26, h = 182 + rnd(i + 50) * 46;
    far += ` L${r1(x)} ${r1(h)} L${r1(x + w)} ${r1(h)}`;
    x += w; i++;
  }
  far += " L480 320 L0 320 Z";
}

const cloud = (x, y, s) => ({
  type: "group",
  tag: "puff",
  transform: { x, y, scale: s },
  children: [
    { type: "path", d: "M-62 10 C-66 -2 -50 -12 -36 -8 C-30 -24 -6 -28 6 -16 C16 -26 40 -22 44 -8 C58 -10 70 0 64 10 C40 14 -40 14 -62 10 Z", fill: "gradient:cloud" },
    { type: "path", d: "M-50 -6 C-40 -12 -34 -10 -32 -9 C-26 -22 -6 -24 4 -14 C14 -22 34 -20 40 -9", fill: "none", stroke: "#4a5677", strokeWidth: 1.4, strokeLinecap: "round", opacity: 0.55 },
  ],
});

const skyline = {
  version: 1,
  meta: {
    name: "Night Skyline",
    description: "A city at night. Each step lights one building's windows in a quick cascade; the moon crosses the sky with the deadline; clouds roll in when you fall behind; fireworks at 100%.",
    palette: ["#0c1322", "#17243b", "#2a3f5f", "#ffd38e", "#ffecc2", "#a8cdef", "#121a29", "#1d2a3f", "#e8edf5", "#ff9f80", "#8fe0d4", "#f5c66c", "#27314a"],
    background: "#0c1322",
    viewBox: [480, 320],
    seed: 4,
  },
  defs: {
    gradients: [
      { id: "sky", type: "linear", stops: [{ offset: 0, color: "#0a101d" }, { offset: 0.55, color: "#15223a" }, { offset: 1, color: "#2b3d5b" }] },
      { id: "horizon", type: "radial", cx: 0.5, cy: 1, r: 0.75, stops: [{ offset: 0, color: "#f0a868", opacity: 0.38 }, { offset: 0.5, color: "#c8786a", opacity: 0.12 }, { offset: 1, color: "#c8786a", opacity: 0 }] },
      { id: "moonHalo", type: "radial", stops: [{ offset: 0, color: "#dfe8f6", opacity: 0.38 }, { offset: 0.35, color: "#b9c9e4", opacity: 0.12 }, { offset: 1, color: "#b9c9e4", opacity: 0 }] },
      { id: "moonDisc", type: "radial", cx: 0.38, cy: 0.35, r: 0.7, stops: [{ offset: 0, color: "#fbfcff" }, { offset: 1, color: "#cfd8e8" }] },
      { id: "bldg", type: "linear", stops: [{ offset: 0, color: "#22314b" }, { offset: 1, color: "#121a29" }] },
      { id: "farCity", type: "linear", stops: [{ offset: 0, color: "#1a2741" }, { offset: 1, color: "#141f33" }] },
      { id: "winGlow", type: "radial", stops: [{ offset: 0, color: "#ffcf86", opacity: 0.55 }, { offset: 0.5, color: "#ffb36b", opacity: 0.16 }, { offset: 1, color: "#ffb36b", opacity: 0 }] },
      { id: "cloud", type: "linear", stops: [{ offset: 0, color: "#323d5a" }, { offset: 1, color: "#1d2539", opacity: 0.85 }] },
      { id: "street", type: "linear", stops: [{ offset: 0, color: "#151d2c" }, { offset: 1, color: "#0a0f18" }] },
    ],
    filters: [],
  },
  layers: [
    { id: "sky", kind: "shape", nodes: [{ type: "rect", x: 0, y: 0, w: 480, h: 320, fill: "gradient:sky" }] },
    {
      id: "stars",
      kind: "shape",
      nodes: [
        { type: "circle", tag: "star", repeat: { count: 80, seed: 5 }, cx: "rk*480", cy: "rk2*rk2*190+4", r: "0.35+rk3*rk3*1.05", fill: "${rk3<0.2?5:8}", opacity: "0.3+rk3*0.6" },
      ],
    },
    {
      id: "moon",
      kind: "pathFollower",
      driver: "timeUsed",
      points: [[52, 128], [150, 62], [270, 42], [380, 66], [444, 120]],
      duration: 1.2,
      nodes: [
        { type: "circle", r: 54, fill: "gradient:moonHalo", tag: "moonHalo" },
        { type: "circle", r: 13, fill: "gradient:moonDisc" },
        { type: "circle", cx: -4, cy: -3, r: 2.6, fill: "#aeb9cc", opacity: 0.35 },
        { type: "circle", cx: 4.5, cy: 3.5, r: 1.8, fill: "#aeb9cc", opacity: 0.3 },
        { type: "circle", cx: 2, cy: -6, r: 1.1, fill: "#aeb9cc", opacity: 0.3 },
      ],
    },
    {
      id: "clouds",
      kind: "timeReactive",
      nodes: [{ type: "group", tag: "clouds", children: [cloud(120, 70, 1.15), cloud(300, 52, 1.35), cloud(420, 96, 0.95), cloud(210, 118, 0.8)] }],
      bindings: [
        { target: "clouds", prop: "opacity", driver: "pace", stops: [[-0.3, 0.95], [-0.2, 0.92], [-0.12, 0]], duration: 1.6 },
        { target: "clouds", prop: "x", driver: "pace", stops: [[-0.3, 0], [-0.2, 0], [-0.1, -150]], duration: 1.8 },
      ],
    },
    { id: "cityGlow", kind: "fill", mode: "glow", bounds: [0, 120, 480, 200], opacityRange: [0.35, 1], duration: 1.2, nodes: [{ type: "rect", x: 0, y: 120, w: 480, h: 200, fill: "gradient:horizon" }] },
    {
      id: "farCity",
      kind: "shape",
      nodes: [
        { type: "path", d: far, fill: "gradient:farCity" },
        { type: "rect", repeat: { count: 46, seed: 9 }, x: "rk*478", y: "214+rk2*70", w: 1.6, h: 2, fill: "${rk3<0.3?5:3}", opacity: "0.18+rk3*0.3" },
      ],
    },
    {
      id: "buildings",
      kind: "perStepElement",
      layout: { type: "grid", area: [14, 116, 452, 192], columns: "auto", gap: 5, widthJitter: 0.42, height: [74, 180] },
      count: { min: 6, max: 12 },
      distribute: "spread",
      element: {
        emitPoint: ["w/2", -6],
        pivot: ["w/2", "h"],
        hitArea: [{ type: "rect", x: 0, y: -16, w: "w", h: "h+16" }],
        nodes: [
          { type: "ellipse", tag: "glow", cx: "w/2", cy: "h*0.4", rx: "w*1.25", ry: "h*0.75", fill: "gradient:winGlow" },
          { type: "ellipse", cx: "w/2", cy: "h*0.45", rx: "w*1.1", ry: "h*0.65", fill: "gradient:winGlow", opacity: 0.45, visibleWhen: "done", enter: { type: "fade", duration: 1.2 } },
          { type: "line", if: "r2<0.3", x1: "w*0.5", y1: 0, x2: "w*0.5", y2: -15, stroke: "#2b3853", strokeWidth: 1.2 },
          { type: "circle", if: "r2<0.3", tag: "beacon", cx: "w*0.5", cy: -15.5, r: 1.4, fill: "#ff6f61" },
          { type: "rect", if: "r2>=0.3 && r2<0.55", x: "w*0.16", y: -8, w: "w*0.68", h: 9, fill: "#1e2b42" },
          { type: "rect", if: "r2>=0.3 && r2<0.55", x: "w*0.32", y: -14, w: "w*0.36", h: 7, fill: "#1b273c" },
          { type: "polygon", if: "r2>=0.55 && r2<0.75", points: "0,0.5 {w},0.5 {w},-11", fill: "#1f2c44" },
          { type: "rect", if: "r2>=0.75", x: -1.5, y: -3, w: "w+3", h: 3.5, fill: "#2a3854" },
          { type: "rect", x: 0, y: 0, w: "w", h: "h", fill: "gradient:bldg" },
          { type: "rect", x: 0, y: 0, w: 1.2, h: "h", fill: "#9fb3d6", opacity: 0.1 },
          { type: "rect", x: "w*0.7", y: 0, w: "w*0.3", h: "h", fill: "#05080e", opacity: 0.22 },
        ],
        cells: {
          arrange: { type: "grid", area: [5, 9, "w-10", "h-16"], cellW: 4, cellH: 5.5, gapX: 3.5, gapY: 5 },
          off: [{ type: "rect", tag: "winOff", x: "cx-cw/2", y: "cy-ch/2", w: "cw", h: "ch", rx: 0.6, fill: "#3b4b69", opacity: 0.42 }],
          on: [{ type: "rect", x: "cx-cw/2", y: "cy-ch/2", w: "cw", h: "ch", rx: 0.6, fill: "${cr3<0.16?5:(cr3<0.55?3:4)}" }],
          onRatio: 0.84,
          fillerOnRatio: 0.12,
          order: "bottomUp",
          stagger: 0.018,
          maxDuration: 0.55,
          delay: 0.05,
          enter: { type: "pop", duration: 0.28, from: 0.55, ease: "snappy" },
        },
      },
    },
    {
      id: "street",
      kind: "shape",
      nodes: [
        { type: "rect", x: 0, y: 306, w: 480, h: 14, fill: "gradient:street" },
        { type: "rect", x: 0, y: 306, w: 480, h: 0.8, fill: "#3a4a68", opacity: 0.6 },
        { type: "rect", repeat: { count: 16, seed: 2 }, x: "k*30+6", y: 313, w: 12, h: 0.8, fill: "#4a5a78", opacity: 0.45 },
      ],
    },
    {
      id: "traffic",
      kind: "idle",
      motion: "travel",
      amplitude: 560,
      period: [9, 14],
      nodes: [
        { type: "group", children: [{ type: "circle", cx: -40, cy: 311, r: 1.1, fill: "#ffe2a6" }, { type: "circle", cx: -35, cy: 311, r: 1.1, fill: "#ffe2a6" }] },
        { type: "group", children: [{ type: "circle", cx: -120, cy: 311, r: 1.1, fill: "#ffe2a6" }, { type: "circle", cx: -115, cy: 311, r: 1.1, fill: "#ffe2a6" }] },
      ],
    },
    {
      id: "trafficBack",
      kind: "idle",
      motion: "travel",
      amplitude: -560,
      period: [10, 15],
      nodes: [
        { type: "group", children: [{ type: "circle", cx: 520, cy: 316, r: 1, fill: "#ff7468" }, { type: "circle", cx: 525, cy: 316, r: 1, fill: "#ff7468" }] },
        { type: "group", children: [{ type: "circle", cx: 610, cy: 316, r: 1, fill: "#ff7468" }, { type: "circle", cx: 615, cy: 316, r: 1, fill: "#ff7468" }] },
      ],
    },
    { id: "twinkle", kind: "idle", target: "star", motion: "twinkle", min: 0.2, period: [1.8, 4.2], sample: 0.55 },
    { id: "flicker", kind: "idle", target: "winOff", motion: "flicker", min: 0.25, period: [2.5, 6], sample: 0.14 },
    { id: "beacons", kind: "idle", target: "beacon", motion: "twinkle", min: 0.15, period: [1.6, 2.2] },
    { id: "cloudDrift", kind: "idle", target: "puff", motion: "drift", amplitude: 9, period: [16, 24] },
    { id: "moonBreath", kind: "idle", target: "moonHalo", motion: "pulse", amplitude: 0.07, period: [5, 7] },
    {
      id: "windowSparks",
      kind: "particles",
      emitter: { shape: "spark", colors: ["$3", "$4"], count: [8, 12], speed: [20, 60], angle: -90, spread: 80, gravity: 45, drag: 0.4, life: [0.5, 0.95], size: [1.6, 2.6], sizeEnd: 0.4, blend: "add" },
    },
    {
      id: "rocket",
      kind: "particles",
      emitter: { shape: "streak", colors: ["#ffeccc"], count: 1, angle: -90, spread: 18, speed: [250, 300], gravity: 100, drag: 0.8, life: [0.95, 1.2], size: [1.2, 1.6], trail: 0.05, blend: "add", onDeath: "burst" },
    },
    {
      id: "burst",
      kind: "particles",
      emitter: { shape: "spark", colors: ["$9", "$10", "$11", "#ffd9a8"], colorMode: "perBurst", count: [70, 90], speed: [55, 135], spread: 360, gravity: 30, drag: 0.3, life: [1.3, 2.1], size: [1.8, 2.8], sizeEnd: 0.35, blend: "add", onDeath: "crackle" },
    },
    {
      id: "crackle",
      kind: "particles",
      emitter: { shape: "circle", colors: ["#fff3d6"], count: 1, speed: [0, 6], spread: 360, gravity: 20, life: [0.2, 0.45], size: [1, 1.6], blend: "add", opacity: 0.8 },
    },
  ],
  onStepComplete: [
    { type: "glow", target: "element", peak: 1, duration: 1.2, delay: 0.08 },
    { type: "particles", emitter: "windowSparks", at: "element", delay: 0.12 },
    { type: "pulse", target: "element", scale: 1.035, duration: 0.5, delay: 0.05 },
  ],
  onStepUndo: [{ type: "pulse", target: "element", scale: 0.97, duration: 0.4 }],
  milestones: [
    { at: 0.5, effects: [{ type: "particles", emitter: "rocket", at: "area", area: [200, 302, 80, 2] }] },
  ],
  finale: {
    duration: 3,
    effects: [
      { type: "particles", emitter: "rocket", at: "area", area: [50, 302, 380, 2], repeat: 10, interval: 0.28 },
      { type: "flash", color: "#ffecc2", peak: 0.06, duration: 1.2, delay: 1 },
      { type: "glow", target: "glow", peak: 0.7, duration: 1.6, delay: 0.9 },
    ],
  },
};

writeFileSync(new URL("../bonsai.json", import.meta.url), JSON.stringify(bonsai, null, 2) + "\n");
writeFileSync(new URL("../night-skyline.json", import.meta.url), JSON.stringify(skyline, null, 2) + "\n");
console.log("themes written");

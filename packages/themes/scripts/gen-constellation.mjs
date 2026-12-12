// Authoring aid for themes/constellation.json (the JSON file is the deliverable).
// Usage (from packages/themes): node scripts/gen-constellation.mjs
import { writeFileSync } from "node:fs";

const CENTER = [240, 122]; // pivot shared by the stars and links layers so they pulse together

const theme = {
  version: 1,
  meta: {
    name: "Constellation",
    description: "A quiet night sky. Each step is a star; finishing it ignites the star and draws a line from the previous one. Dawn creeps up the horizon as the deadline nears; at 100% the constellation takes the task's name.",
    palette: ["#04060d", "#0a0f26", "#17143f", "#eef1ff", "#aab8ff", "#c9a7ff", "#f3b8d4", "#ffb47a", "#6b4c9a", "#2a3f8f"],
    background: "#04060d",
    viewBox: [480, 320],
    seed: 23,
  },
  defs: {
    gradients: [
      { id: "sky", type: "linear", stops: [{ offset: 0, color: "#03050b" }, { offset: 0.55, color: "#0a0f26" }, { offset: 1, color: "#181443" }] },
      { id: "milky", type: "radial", stops: [{ offset: 0, color: "#dcd6ff", opacity: 0.075 }, { offset: 0.6, color: "#b9b2ff", opacity: 0.03 }, { offset: 1, color: "#b9b2ff", opacity: 0 }] },
      { id: "milkyCore", type: "radial", stops: [{ offset: 0, color: "#f2eeff", opacity: 0.06 }, { offset: 1, color: "#f2eeff", opacity: 0 }] },
      { id: "dawnBlue", type: "linear", stops: [{ offset: 0, color: "#2a3f8f", opacity: 0 }, { offset: 1, color: "#2a3f8f", opacity: 0.6 }] },
      { id: "dawnPurple", type: "linear", stops: [{ offset: 0, color: "#6b4c9a", opacity: 0 }, { offset: 1, color: "#7a4f9e", opacity: 0.65 }] },
      { id: "dawnOrange", type: "radial", cy: 0.75, stops: [{ offset: 0, color: "#ffb47a", opacity: 0.6 }, { offset: 0.45, color: "#e98a6d", opacity: 0.22 }, { offset: 1, color: "#e98a6d", opacity: 0 }] },
      { id: "nebulaPink", type: "radial", stops: [{ offset: 0, color: "#f3b8d4", opacity: 0.11 }, { offset: 1, color: "#f3b8d4", opacity: 0 }] },
      { id: "nebulaViolet", type: "radial", stops: [{ offset: 0, color: "#b48cff", opacity: 0.13 }, { offset: 1, color: "#b48cff", opacity: 0 }] },
      { id: "starHalo", type: "radial", stops: [{ offset: 0, color: "#e8edff", opacity: 0.42 }, { offset: 0.35, color: "#aab8ff", opacity: 0.12 }, { offset: 1, color: "#aab8ff", opacity: 0 }] },
      { id: "starFaint", type: "radial", stops: [{ offset: 0, color: "#aab8ff", opacity: 0.22 }, { offset: 1, color: "#aab8ff", opacity: 0 }] },
    ],
    filters: [],
  },
  layers: [
    { id: "sky", kind: "shape", nodes: [{ type: "rect", x: 0, y: 0, w: 480, h: 320, fill: "gradient:sky" }] },
    {
      id: "milkyWay",
      kind: "shape",
      nodes: [
        { type: "ellipse", cx: 240, cy: 150, rx: 300, ry: 46, fill: "gradient:milky", transform: { rotate: -17 }, origin: [240, 150] },
        { type: "ellipse", cx: 250, cy: 146, rx: 210, ry: 16, fill: "gradient:milkyCore", transform: { rotate: -17 }, origin: [250, 146] },
      ],
    },
    {
      id: "dawn",
      kind: "timeReactive",
      nodes: [
        { type: "rect", tag: "dawnBlue", x: 0, y: 110, w: 480, h: 210, fill: "gradient:dawnBlue" },
        { type: "rect", tag: "dawnPurple", x: 0, y: 180, w: 480, h: 140, fill: "gradient:dawnPurple" },
        { type: "ellipse", tag: "dawnOrange", cx: 240, cy: 330, rx: 330, ry: 80, fill: "gradient:dawnOrange" },
      ],
      bindings: [
        { target: "dawnBlue", prop: "opacity", driver: "timeUsed", stops: [[0.2, 0], [0.55, 0.75], [1, 0.65]], duration: 1.2 },
        { target: "dawnPurple", prop: "opacity", driver: "timeUsed", stops: [[0.5, 0], [0.85, 0.8], [1, 0.85]], duration: 1.2 },
        { target: "dawnOrange", prop: "opacity", driver: "timeUsed", stops: [[0.78, 0], [1, 0.7]], duration: 1.2 },
      ],
    },
    {
      id: "dawnHurry",
      kind: "timeReactive",
      nodes: [
        { type: "rect", tag: "hurryPurple", x: 0, y: 170, w: 480, h: 150, fill: "gradient:dawnPurple" },
        { type: "ellipse", tag: "hurryOrange", cx: 240, cy: 334, rx: 300, ry: 64, fill: "gradient:dawnOrange" },
      ],
      bindings: [
        { target: "hurryPurple", prop: "opacity", driver: "pace", stops: [[-1, 0.7], [-0.2, 0.45], [-0.12, 0]], duration: 2 },
        { target: "hurryOrange", prop: "opacity", driver: "pace", stops: [[-1, 0.55], [-0.2, 0.3], [-0.12, 0]], duration: 2 },
      ],
    },
    {
      id: "nebula",
      kind: "shape",
      visibleWhen: { progress: [0.5, 1] },
      enter: { type: "fade", duration: 3 },
      nodes: [
        { type: "ellipse", tag: "nebula", cx: 196, cy: 132, rx: 170, ry: 92, fill: "gradient:nebulaViolet" },
        { type: "ellipse", tag: "nebula", cx: 306, cy: 104, rx: 150, ry: 78, fill: "gradient:nebulaPink" },
        { type: "ellipse", cx: 262, cy: 150, rx: 70, ry: 36, fill: "gradient:nebulaPink", opacity: 0.8 },
      ],
    },
    {
      id: "backgroundStars",
      kind: "timeReactive",
      nodes: [
        { type: "circle", tag: "bgStar", repeat: { count: 150, seed: 5 }, cx: "rk*480", cy: "rk2*300+4", r: "0.22+rk3*rk3*0.7", fill: "${rk3<0.25?4:3}", opacity: "(0.18+rk3*0.55)*(1-rk2*rk2*0.55)" },
        { type: "circle", tag: "bgStar", repeat: { count: 90, seed: 9 }, cx: "rk*500-10", cy: "230-(rk*500)*0.306+(rk2-0.5)*rk3*58", r: "0.2+rk3*0.35", fill: "#dcd6ff", opacity: "0.15+rk2*0.3" },
      ],
      bindings: [{ target: "*", prop: "opacity", driver: "pace", stops: [[-1, 0.55], [-0.2, 0.72], [-0.12, 1]], duration: 2 }],
    },
    {
      id: "lines",
      kind: "links",
      of: "stars",
      tag: "constellation",
      origin: CENTER,
      trim: [6.5, 6.5],
      enter: { type: "draw", duration: 0.95, delay: 0.45, ease: "smooth" },
      nodes: [
        { type: "line", x1: 0, y1: 0, x2: "len", y2: 0, stroke: "#aab8ff", strokeWidth: 2.4, opacity: 0.1, strokeLinecap: "round" },
        { type: "line", x1: 0, y1: 0, x2: "len", y2: 0, stroke: "#dde4ff", strokeWidth: 0.6, opacity: 0.75, strokeLinecap: "round" },
        {
          type: "group",
          visibleWhen: "finale",
          enter: { type: "fade", duration: 1.4, delay: 0.25 },
          children: [
            { type: "line", x1: 0, y1: 0, x2: "len", y2: 0, stroke: "#c8d2ff", strokeWidth: 4, opacity: 0.16, strokeLinecap: "round" },
            { type: "line", x1: 0, y1: 0, x2: "len", y2: 0, stroke: "#ffffff", strokeWidth: 0.9, opacity: 0.95, strokeLinecap: "round" },
          ],
        },
      ],
    },
    {
      id: "stars",
      kind: "perStepElement",
      tag: "constellation",
      origin: CENTER,
      layout: { type: "scatter", area: [78, 40, 324, 156], minDistance: 54, keyBy: "step" },
      count: { min: 0, max: 16 },
      distribute: "sequential",
      element: {
        hitArea: [{ type: "circle", r: 13 }],
        nodes: [
          { type: "circle", r: 6, fill: "gradient:starFaint" },
          { type: "circle", r: 1.3, fill: "$4", opacity: 0.5 },
          { type: "circle", tag: "ripple", r: 6, fill: "none", stroke: "#e8edff", strokeWidth: 0.5 },
          {
            type: "group",
            visibleWhen: "done",
            enter: { type: "grow", from: 0.15, duration: 0.85, ease: "smooth" },
            origin: [0, 0],
            children: [
              { type: "circle", r: 17, fill: "gradient:starHalo" },
              {
                type: "group",
                tag: "starTwinkle",
                origin: [0, 0],
                children: [
                  { type: "line", x1: -7.5, y1: 0, x2: 7.5, y2: 0, stroke: "#eef1ff", strokeWidth: 0.4, opacity: 0.55, strokeLinecap: "round" },
                  { type: "line", x1: 0, y1: -7.5, x2: 0, y2: 7.5, stroke: "#eef1ff", strokeWidth: 0.4, opacity: 0.55, strokeLinecap: "round" },
                  { type: "circle", r: 3.4, fill: "#dfe6ff", opacity: 0.3 },
                  { type: "circle", r: 2.1, fill: "#ffffff" },
                ],
              },
            ],
          },
          { type: "circle", r: 26, fill: "gradient:starHalo", opacity: 0.8, visibleWhen: { slot: "done", finale: true }, enter: { type: "fade", duration: 1.4, delay: 0.25 } },
        ],
      },
    },
    {
      id: "name",
      kind: "shape",
      visibleWhen: "finale",
      enter: { type: "rise", from: 5, duration: 2.2, delay: 1.1, ease: "soft" },
      nodes: [
        { type: "text", text: "{{title|Your Constellation}}", x: 240, y: 252, size: 21, font: "serif", weight: 400, letterSpacing: 1.2, fill: "#eef0ff", opacity: 0.94 },
        { type: "line", x1: 214, y1: 268, x2: 266, y2: 268, stroke: "#cfd8ff", strokeWidth: 0.5, opacity: 0.4 },
      ],
    },
    { id: "bgTwinkle", kind: "idle", target: "bgStar", motion: "twinkle", min: 0.3, period: [4, 9], sample: 0.35 },
    { id: "starTwinkle", kind: "idle", target: "starTwinkle", motion: "twinkle", min: 0.72, period: [3, 6] },
    { id: "nebulaDrift", kind: "idle", target: "nebula", motion: "drift", amplitude: 6, period: [30, 44] },
    {
      id: "shootingStar",
      kind: "particles",
      emitter: { shape: "streak", colors: ["#ffffff", "#d6e0ff"], count: 1, angle: 158, spread: 10, speed: [280, 360], gravity: 0, drag: 1, life: [0.45, 0.75], size: [0.7, 1], trail: 0.11, blend: "add", opacity: 0.75 },
      continuous: { rate: 0.06, when: "always", area: [180, 8, 300, 90] },
    },
    {
      id: "ignite",
      kind: "particles",
      emitter: { shape: "star", colors: ["#ffffff", "#c9d4ff"], count: 5, speed: [6, 20], spread: 360, gravity: 0, drag: 0.3, life: [0.6, 1.1], size: [2, 3.4], sizeEnd: 0.2, spin: [20, 80], blend: "add", opacity: 0.85 },
    },
  ],
  onStepComplete: [
    { type: "ripple", target: "element", scale: 3.4, peak: 0.7, duration: 1.5, delay: 0.1 },
    { type: "particles", emitter: "ignite", at: "element", delay: 0.15 },
  ],
  milestones: [{ at: 0.5, effects: [{ type: "flash", color: "#c9a7ff", peak: 0.035, duration: 2 }] }],
  finale: {
    duration: 3,
    effects: [
      { type: "pulse", target: "constellation", scale: 1.035, duration: 1.4, delay: 0.25 },
      { type: "flash", color: "#cfd8ff", peak: 0.04, duration: 1.6, delay: 0.25 },
    ],
  },
};

writeFileSync(new URL("../constellation.json", import.meta.url), JSON.stringify(theme, null, 2) + "\n");
console.log("constellation.json written");

// Authoring aid for themes/potion-jar.json (the JSON file is the deliverable).
// Usage (from packages/themes): node scripts/gen-potion.mjs
import { writeFileSync } from "node:fs";

const CX = 230, CY = 196, R = 62, RI = 58; // flask bulb (outer / inner radius)
const NECK_L = 217, NECK_R = 243, NECK_TOP = 80;
const neckJoin = CY - Math.sqrt(R * R - (CX - NECK_L) ** 2); // y where neck meets bulb
const contour = `M${NECK_L} ${NECK_TOP} L${NECK_L} ${neckJoin.toFixed(1)} A${R} ${R} 0 1 0 ${NECK_R} ${neckJoin.toFixed(1)} L${NECK_R} ${NECK_TOP} Z`;

// Liquid: bounds y 84..256 (h 172); progress 0..1 → level 0.08..0.80
const FB = [168, 84, 124, 172];
const RANGE = [0.08, 0.8];
const surfaceAt = (p) => FB[1] + FB[3] * (1 - (RANGE[0] + p * (RANGE[1] - RANGE[0])));
const MARK_X = 223;

// Candle
const CDX = 352, C_TOP = 168, C_BOT = 256, C_H = C_BOT - C_TOP, C_MIN = 0.32;
const DROP = +(C_H * (1 - C_MIN)).toFixed(2);
const FLAME_Y = C_TOP - 8;

const theme = {
  version: 1,
  meta: {
    name: "Potion Jar",
    description: "A round glass flask on an alchemist's table at night. Glowing liquid rises with each step; a candle burns down toward the deadline; at 100% the cork pops and the potion blazes.",
    palette: ["#140d0c", "#2a1a15", "#4a2f22", "#6b4630", "#3a1666", "#6d4bd1", "#38c9c0", "#9ff5e8", "#ffcf8a", "#ffb35c", "#f4e6c8", "#c9b3ff", "#fff1d6"],
    background: "#140d0c",
    viewBox: [480, 320],
    seed: 11,
  },
  defs: {
    gradients: [
      { id: "wall", type: "radial", cx: 0.72, cy: 0.42, r: 0.75, stops: [{ offset: 0, color: "#3a2520" }, { offset: 0.55, color: "#21150f" }, { offset: 1, color: "#120b0a" }] },
      { id: "window", type: "linear", stops: [{ offset: 0, color: "#1b2340" }, { offset: 1, color: "#2c2f52" }] },
      { id: "moonGlow", type: "radial", stops: [{ offset: 0, color: "#c9d6ff", opacity: 0.5 }, { offset: 1, color: "#c9d6ff", opacity: 0 }] },
      { id: "shelf", type: "linear", stops: [{ offset: 0, color: "#3b281e" }, { offset: 1, color: "#24170f" }] },
      { id: "tableTop", type: "linear", stops: [{ offset: 0, color: "#3d2618" }, { offset: 1, color: "#5b3b25" }] },
      { id: "tableFront", type: "linear", stops: [{ offset: 0, color: "#2f1d13" }, { offset: 1, color: "#150d09" }] },
      { id: "candleLight", type: "radial", stops: [{ offset: 0, color: "#ffb35c", opacity: 0.42 }, { offset: 0.35, color: "#ff9a3c", opacity: 0.14 }, { offset: 1, color: "#ff9a3c", opacity: 0 }] },
      { id: "tablePool", type: "radial", stops: [{ offset: 0, color: "#ffbf73", opacity: 0.35 }, { offset: 1, color: "#ffbf73", opacity: 0 }] },
      { id: "potionGlow", type: "radial", stops: [{ offset: 0, color: "#8a63ff", opacity: 0.5 }, { offset: 0.45, color: "#5b3bc9", opacity: 0.18 }, { offset: 1, color: "#5b3bc9", opacity: 0 }] },
      { id: "potionGlowTeal", type: "radial", stops: [{ offset: 0, color: "#4fe6d6", opacity: 0.45 }, { offset: 0.5, color: "#38c9c0", opacity: 0.14 }, { offset: 1, color: "#38c9c0", opacity: 0 }] },
      { id: "caustic", type: "radial", stops: [{ offset: 0, color: "#7ff0e2", opacity: 0.55 }, { offset: 1, color: "#7ff0e2", opacity: 0 }] },
      { id: "contact", type: "radial", stops: [{ offset: 0, color: "#000000", opacity: 0.55 }, { offset: 1, color: "#000000", opacity: 0 }] },
      // Liquid paints are in the liquid's own coordinates: they move with the surface (local y≈80 is the surface).
      { id: "liquid", type: "linear", units: "user", x1: 0, y1: 78, x2: 0, y2: 230, stops: [{ offset: 0, color: "#5fe3d3" }, { offset: 0.07, color: "#7a5ce0" }, { offset: 0.4, color: "#5a2fb8" }, { offset: 1, color: "#2a0c52" }] },
      { id: "liquidCore", type: "radial", units: "user", cx: 218, cy: 122, r: 62, stops: [{ offset: 0, color: "#d9c6ff", opacity: 0.38 }, { offset: 1, color: "#d9c6ff", opacity: 0 }] },
      { id: "liquidBlaze", type: "radial", units: "user", cx: 230, cy: 150, r: 110, stops: [{ offset: 0, color: "#f0e8ff", opacity: 0.55 }, { offset: 0.5, color: "#9ff5e8", opacity: 0.22 }, { offset: 1, color: "#9ff5e8", opacity: 0 }] },
      { id: "liquidTeal", type: "linear", units: "user", x1: 0, y1: 78, x2: 0, y2: 230, stops: [{ offset: 0, color: "#8ff7ea" }, { offset: 0.35, color: "#2fc2b6" }, { offset: 1, color: "#1a6f8a" }] },
      { id: "glassBack", type: "radial", cx: 0.4, cy: 0.38, r: 0.7, stops: [{ offset: 0, color: "#cbbcff", opacity: 0.1 }, { offset: 1, color: "#cbbcff", opacity: 0.03 }] },
      { id: "glassEdge", type: "radial", cx: 0.5, cy: 0.5, r: 0.5, stops: [{ offset: 0.82, color: "#ffffff", opacity: 0 }, { offset: 0.97, color: "#e8e0ff", opacity: 0.16 }, { offset: 1, color: "#ffffff", opacity: 0.05 }] },
      { id: "lip", type: "linear", stops: [{ offset: 0, color: "#f2ecff", opacity: 0.4 }, { offset: 1, color: "#b9a8e6", opacity: 0.18 }] },
      { id: "cork", type: "linear", stops: [{ offset: 0, color: "#c39566" }, { offset: 0.5, color: "#a57a4f" }, { offset: 1, color: "#73502f" }] },
      { id: "wax", type: "linear", x1: 0, y1: 0, x2: 1, y2: 0, stops: [{ offset: 0, color: "#f7ead0" }, { offset: 0.55, color: "#e3cfa7" }, { offset: 1, color: "#a88d66" }] },
      { id: "brass", type: "linear", x1: 0, y1: 0, x2: 1, y2: 0, stops: [{ offset: 0, color: "#c9a25c" }, { offset: 0.5, color: "#8c6a33" }, { offset: 1, color: "#5a4220" }] },
      { id: "flame", type: "linear", stops: [{ offset: 0, color: "#fff4cf", opacity: 0.0 }, { offset: 0.25, color: "#ffd27a" }, { offset: 0.75, color: "#ff9a3c" }, { offset: 1, color: "#ff7a2a" }] },
      { id: "flameCore", type: "linear", stops: [{ offset: 0, color: "#ffffff", opacity: 0.3 }, { offset: 1, color: "#fff6d8" }] },
      { id: "flameHalo", type: "radial", stops: [{ offset: 0, color: "#ffd38a", opacity: 0.55 }, { offset: 1, color: "#ffb35c", opacity: 0 }] },
      { id: "markGlint", type: "radial", stops: [{ offset: 0, color: "#fff1c9", opacity: 0.9 }, { offset: 1, color: "#fff1c9", opacity: 0 }] },
      { id: "finaleGlow", type: "radial", stops: [{ offset: 0, color: "#b8fff4", opacity: 0.6 }, { offset: 0.4, color: "#7d5cff", opacity: 0.25 }, { offset: 1, color: "#7d5cff", opacity: 0 }] },
    ],
    filters: [],
  },
  layers: [
    /* ---------- room ---------- */
    { id: "wall", kind: "shape", nodes: [{ type: "rect", x: 0, y: 0, w: 480, h: 320, fill: "gradient:wall" }] },
    {
      id: "window",
      kind: "shape",
      nodes: [
        { type: "circle", cx: 78, cy: 70, r: 40, fill: "#0d0907" },
        { type: "circle", cx: 78, cy: 70, r: 34, fill: "gradient:window" },
        { type: "circle", cx: 92, cy: 56, r: 22, fill: "gradient:moonGlow" },
        { type: "circle", cx: 92, cy: 56, r: 6, fill: "#e6ebff", opacity: 0.85 },
        { type: "circle", tag: "winStar", repeat: { count: 7, seed: 4 }, cx: "56+rk*40", cy: "50+rk2*36", r: "0.5+rk3*0.5", fill: "#e6ebff", opacity: 0.7 },
        { type: "line", x1: 78, y1: 36, x2: 78, y2: 104, stroke: "#0d0907", strokeWidth: 3 },
        { type: "line", x1: 44, y1: 70, x2: 112, y2: 70, stroke: "#0d0907", strokeWidth: 3 },
        { type: "circle", cx: 78, cy: 70, r: 37, fill: "none", stroke: "#3a2a20", strokeWidth: 2 },
      ],
    },
    {
      id: "shelf",
      kind: "shape",
      nodes: [
        { type: "rect", x: 150, y: 52, w: 300, h: 7, rx: 1.5, fill: "gradient:shelf" },
        { type: "rect", x: 150, y: 52, w: 300, h: 1, fill: "#6b4630", opacity: 0.5 },
        { type: "rect", x: 166, y: 24, w: 10, h: 28, rx: 1, fill: "#2a1b16" },
        { type: "rect", x: 178, y: 18, w: 8, h: 34, rx: 1, fill: "#33201a" },
        { type: "rect", x: 188, y: 28, w: 12, h: 24, rx: 1, fill: "#271813" },
        { type: "path", d: "M392 52 L392 36 Q392 30 398 30 L398 22 L404 22 L404 30 Q410 30 410 36 L410 52 Z", fill: "#2c1d18" },
        { type: "circle", cx: 428, cy: 42, r: 10, fill: "#2a1c17" },
        { type: "rect", x: 424, y: 26, w: 8, h: 7, fill: "#2a1c17" },
        { type: "path", d: "M300 52 C300 40 308 34 318 34 C328 34 336 40 336 52 Z", fill: "#251812" },
      ],
    },
    {
      id: "candleRoomLight",
      kind: "timeReactive",
      nodes: [
        {
          type: "group",
          tag: "lightMove",
          children: [
            { type: "group", tag: "lightFlicker", children: [{ type: "group", tag: "lightNerves", children: [{ type: "ellipse", cx: CDX, cy: FLAME_Y - 6, rx: 210, ry: 170, fill: "gradient:candleLight" }] }] },
          ],
        },
      ],
      bindings: [
        { target: "lightMove", prop: "y", driver: "timeUsed", stops: [[0, 0], [1, DROP]], duration: 1 },
        { target: "lightMove", prop: "opacity", driver: "timeUsed", stops: [[0, 1], [1, 0.72]], duration: 1 },
      ],
    },

    /* ---------- table ---------- */
    {
      id: "table",
      kind: "shape",
      nodes: [
        { type: "path", d: "M0 238 L480 238 L480 268 L0 268 Z", fill: "gradient:tableTop" },
        { type: "path", tag: "grain", repeat: { count: 9, seed: 8 }, d: "M{-20+rk*60} {242+k*3} C{120+rk2*40} {241+k*3} {300+rk3*40} {244+k*3} {500} {242.5+k*3}", fill: "none", stroke: "#24160e", strokeWidth: 0.6, opacity: 0.45 },
        { type: "rect", x: 0, y: 268, w: 480, h: 52, fill: "gradient:tableFront" },
        { type: "rect", x: 0, y: 267.5, w: 480, h: 1.2, fill: "#8a5d3d", opacity: 0.55 },
        { type: "ellipse", cx: CDX, cy: 256, rx: 120, ry: 22, fill: "gradient:tablePool" },
      ],
    },
    {
      id: "potionLight",
      kind: "timeReactive",
      nodes: [
        { type: "ellipse", tag: "tableGlow", cx: CX, cy: 258, rx: 120, ry: 18, fill: "gradient:caustic" },
        { type: "ellipse", cx: CX, cy: 258, rx: 66, ry: 8, fill: "gradient:contact" },
        { type: "ellipse", tag: "auraPurple", cx: CX, cy: CY - 4, rx: 130, ry: 118, fill: "gradient:potionGlow" },
        { type: "ellipse", cx: CX, cy: CY - 4, rx: 132, ry: 120, fill: "gradient:potionGlowTeal", visibleWhen: { progress: [0.5, 1] }, enter: { type: "fade", duration: 1.4 } },
      ],
      bindings: [
        { target: "tableGlow", prop: "opacity", driver: "progress", stops: [[0, 0.25], [0.49, 0.55], [0.5, 0.8], [1, 1]], duration: 0.9 },
        { target: "auraPurple", prop: "opacity", driver: "progress", stops: [[0, 0.3], [0.49, 0.6], [0.5, 0.85], [1, 1]], duration: 0.9 },
      ],
    },
    {
      id: "finaleAura",
      kind: "shape",
      visibleWhen: "finale",
      enter: { type: "fade", duration: 0.8, delay: 0.2 },
      nodes: [{ type: "ellipse", tag: "finaleBreath", cx: CX, cy: CY - 10, rx: 170, ry: 150, fill: "gradient:finaleGlow" }],
    },
    { id: "pulseGlow", kind: "shape", nodes: [{ type: "ellipse", tag: "pulseGlow", cx: CX, cy: CY - 6, rx: 150, ry: 132, fill: "gradient:potionGlowTeal" }] },

    /* ---------- candle ---------- */
    {
      id: "candle",
      kind: "timeReactive",
      nodes: [
        { type: "ellipse", cx: CDX + 4, cy: 259, rx: 34, ry: 5, fill: "gradient:contact" },
        { type: "ellipse", cx: CDX, cy: 256, rx: 26, ry: 6.5, fill: "gradient:brass" },
        { type: "ellipse", cx: CDX, cy: 254.5, rx: 22, ry: 4.5, fill: "#3e2c16" },
        { type: "path", d: `M${CDX + 24} 255 C${CDX + 34} 252 ${CDX + 36} 244 ${CDX + 30} 241 C${CDX + 26} 239 ${CDX + 24} 243 ${CDX + 27} 245`, fill: "none", stroke: "#a07a3e", strokeWidth: 2, strokeLinecap: "round" },
        {
          type: "group",
          tag: "candleBody",
          origin: [CDX, C_BOT],
          children: [
            { type: "rect", x: CDX - 12, y: C_TOP, w: 24, h: C_H, rx: 2, fill: "gradient:wax" },
            { type: "path", d: `M${CDX - 12} ${C_TOP + 2} L${CDX - 12} ${C_TOP + 18} Q${CDX - 12} ${C_TOP + 24} ${CDX - 9} ${C_TOP + 22} L${CDX - 8} ${C_TOP + 8} Z`, fill: "#fbf0da" },
            { type: "path", d: `M${CDX + 3} ${C_TOP + 1} L${CDX + 3} ${C_TOP + 12} Q${CDX + 5} ${C_TOP + 16} ${CDX + 7} ${C_TOP + 12} L${CDX + 7} ${C_TOP + 1} Z`, fill: "#efe0c0", opacity: 0.9 },
            { type: "rect", x: CDX - 10, y: C_TOP, w: 2, h: C_H, fill: "#ffffff", opacity: 0.25 },
          ],
        },
        {
          type: "group",
          tag: "candleTop",
          children: [
            { type: "ellipse", cx: CDX, cy: C_TOP + 0.5, rx: 12, ry: 3, fill: "#fff3dc" },
            { type: "ellipse", cx: CDX, cy: C_TOP + 0.5, rx: 6, ry: 1.4, fill: "#f2dfb6" },
            { type: "path", d: `M${CDX} ${C_TOP} Q${CDX + 1} ${C_TOP - 4} ${CDX} ${FLAME_Y}`, fill: "none", stroke: "#2a1c14", strokeWidth: 1.3, strokeLinecap: "round" },
            {
              type: "group",
              tag: "flameSize",
              origin: [CDX, FLAME_Y + 1],
              children: [
                {
                  type: "group",
                  tag: "flameDance",
                  origin: [CDX, FLAME_Y + 1],
                  children: [
                    {
                      type: "group",
                      tag: "flameNerves",
                      origin: [CDX, FLAME_Y + 1],
                      children: [
                        { type: "circle", cx: CDX, cy: FLAME_Y - 9, r: 26, fill: "gradient:flameHalo" },
                        { type: "path", d: `M${CDX} ${FLAME_Y + 1} C${CDX - 7} ${FLAME_Y - 3} ${CDX - 7.5} ${FLAME_Y - 13} ${CDX} ${FLAME_Y - 27} C${CDX + 7.5} ${FLAME_Y - 13} ${CDX + 7} ${FLAME_Y - 3} ${CDX} ${FLAME_Y + 1} Z`, fill: "gradient:flame" },
                        { type: "path", d: `M${CDX} ${FLAME_Y} C${CDX - 3.4} ${FLAME_Y - 2} ${CDX - 3.6} ${FLAME_Y - 8} ${CDX} ${FLAME_Y - 15} C${CDX + 3.6} ${FLAME_Y - 8} ${CDX + 3.4} ${FLAME_Y - 2} ${CDX} ${FLAME_Y} Z`, fill: "gradient:flameCore" },
                        { type: "ellipse", cx: CDX, cy: FLAME_Y - 0.5, rx: 2.4, ry: 1.6, fill: "#7aa8ff", opacity: 0.55 },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      bindings: [
        { target: "candleBody", prop: "scaleY", driver: "timeUsed", stops: [[0, 1], [1, C_MIN]], duration: 1 },
        { target: "candleTop", prop: "y", driver: "timeUsed", stops: [[0, 0], [1, DROP]], duration: 1 },
        { target: "flameSize", prop: "scale", driver: "timeUsed", stops: [[0, 1], [1, 0.58]], duration: 1 },
      ],
    },

    /* ---------- flask ---------- */
    {
      id: "glassBack",
      kind: "shape",
      nodes: [
        { type: "path", d: contour, fill: "gradient:glassBack" },
        { type: "path", d: `M${CX - 40} ${CY + 30} A48 48 0 0 0 ${CX + 40} ${CY + 30}`, fill: "none", stroke: "#e8e0ff", strokeWidth: 1, opacity: 0.12 },
      ],
    },
    {
      id: "liquid",
      kind: "fill",
      mode: "liquid",
      direction: "up",
      bounds: FB,
      range: RANGE,
      paint: "gradient:liquid",
      clip: [
        { type: "circle", cx: CX, cy: CY, r: RI },
        { type: "rect", x: NECK_L + 3.5, y: NECK_TOP + 2, w: NECK_R - NECK_L - 7, h: 80 },
      ],
      wave: { amplitude: 2.2, wavelength: 34, period: 3.2 },
      slosh: { angle: 5, duration: 1.6, interactive: true },
      tints: [
        { paint: "gradient:liquidCore" },
        { paint: "gradient:liquidTeal", opacity: 0.32, visibleWhen: { progress: [0.5, 1] }, enter: { type: "fade", duration: 1.4 } },
        { paint: "gradient:liquidBlaze", visibleWhen: "finale", enter: { type: "fade", duration: 1.2, delay: 0.1 } },
        { paint: "none", stroke: "#b8fff4", strokeWidth: 1.4, opacity: 0.75 },
      ],
      duration: 0.9,
    },
    {
      id: "marks",
      kind: "perStepElement",
      layout: { type: "path", points: [[MARK_X, +surfaceAt(0).toFixed(2)], [MARK_X, +surfaceAt(1).toFixed(2)]], smooth: false, spacing: "cumulative" },
      count: { min: 0, max: 20 },
      distribute: "sequential",
      element: {
        emitPoint: [7, 0],
        pivot: [7, 0],
        hitArea: [{ type: "rect", x: -6, y: -5, w: 26, h: 10 }],
        nodes: [
          { type: "ellipse", tag: "glow", cx: 7, cy: 0, rx: 16, ry: 6, fill: "gradient:markGlint" },
          { type: "line", x1: 0, y1: 0.7, x2: 14, y2: 0.7, stroke: "#000000", strokeWidth: 0.8, opacity: 0.3 },
          { type: "line", x1: 0, y1: 0, x2: 14, y2: 0, stroke: "#efe6ff", strokeWidth: 0.8, opacity: 0.42, strokeLinecap: "round" },
          { type: "circle", cx: 0, cy: 0, r: 0.9, fill: "#efe6ff", opacity: 0.55 },
          {
            type: "group",
            visibleWhen: "done",
            enter: { type: "fade", duration: 0.5 },
            children: [
              { type: "line", x1: 0, y1: 0, x2: 14, y2: 0, stroke: "#ffe3a8", strokeWidth: 1.1, strokeLinecap: "round" },
              { type: "circle", cx: 14, cy: 0, r: 1.3, fill: "#fff3d0" },
            ],
          },
        ],
      },
    },
    {
      id: "glassFront",
      kind: "shape",
      nodes: [
        { type: "circle", cx: CX, cy: CY, r: R, fill: "gradient:glassEdge" },
        { type: "path", d: contour, fill: "none", stroke: "#e9e1ff", strokeWidth: 1.4, opacity: 0.32 },
        { type: "path", d: `M${CX - 44} ${CY - 22} A48 48 0 0 1 ${CX - 18} ${CY - 46}`, fill: "none", stroke: "#ffffff", strokeWidth: 5, strokeLinecap: "round", opacity: 0.28 },
        { type: "path", d: `M${CX - 49} ${CY - 6} A50 50 0 0 1 ${CX - 47} ${CY - 16}`, fill: "none", stroke: "#ffffff", strokeWidth: 2.5, strokeLinecap: "round", opacity: 0.22 },
        { type: "circle", cx: CX - 26, cy: CY - 40, r: 2.2, fill: "#ffffff", opacity: 0.7 },
        { type: "path", d: `M${CX - 46} ${CY + 24} A50 50 0 0 0 ${CX - 22} ${CY + 47}`, fill: "none", stroke: "#e8e0ff", strokeWidth: 1.6, strokeLinecap: "round", opacity: 0.2 },
        { type: "path", d: `M${CX + 57} ${CY - 18} A60 60 0 0 1 ${CX + 50} ${CY + 33}`, fill: "none", stroke: "#ffc98a", strokeWidth: 2.2, strokeLinecap: "round", opacity: 0.45 },
        { type: "path", d: `M${CX + 47} ${CY - 38} A60 60 0 0 1 ${CX + 54} ${CY - 26}`, fill: "none", stroke: "#ffd9a8", strokeWidth: 1.4, strokeLinecap: "round", opacity: 0.4 },
        { type: "rect", x: NECK_L + 3, y: NECK_TOP + 6, w: 2.6, h: 44, rx: 1.3, fill: "#ffffff", opacity: 0.22 },
        { type: "rect", x: NECK_R - 5, y: NECK_TOP + 10, w: 1.4, h: 36, rx: 0.7, fill: "#ffd9a8", opacity: 0.28 },
        { type: "rect", x: NECK_L - 4, y: NECK_TOP - 7, w: NECK_R - NECK_L + 8, h: 8, rx: 3, fill: "gradient:lip", stroke: "#efe6ff", strokeWidth: 0.8 },
        { type: "rect", x: NECK_L - 2, y: NECK_TOP - 6, w: NECK_R - NECK_L + 4, h: 1.2, rx: 0.6, fill: "#ffffff", opacity: 0.5 },
      ],
    },
    {
      id: "cork",
      kind: "pathFollower",
      driver: "progress",
      range: [0.995, 1],
      orient: true,
      ease: "smooth",
      duration: 1.7,
      points: [[CX, NECK_TOP - 3], [CX - 1, 52], [CX - 14, 30], [CX - 40, 32], [CX - 58, 88], [CX - 70, 196], [CX - 77, 249], [CX - 86, 252.5], [CX - 106, 253]],
      nodes: [
        {
          type: "group",
          children: [
            { type: "path", d: "M-11 -5.6 L10 -7.6 Q12.5 -7.6 12.5 -5.2 L12.5 5.2 Q12.5 7.6 10 7.6 L-11 5.6 Q-12.5 5.6 -12.5 4 L-12.5 -4 Q-12.5 -5.6 -11 -5.6 Z", fill: "gradient:cork" },
            { type: "circle", repeat: { count: 12, seed: 3 }, cx: "-10+rk*21", cy: "-5+rk2*10", r: "0.35+rk3*0.5", fill: "#5a3b22", opacity: 0.6 },
            { type: "line", x1: 6, y1: -7.2, x2: 6, y2: 7.2, stroke: "#7a5534", strokeWidth: 0.7, opacity: 0.6 },
            { type: "path", d: "M-10 -4.8 L9 -6.6", fill: "none", stroke: "#e2bd8f", strokeWidth: 0.9, opacity: 0.55, strokeLinecap: "round" },
          ],
        },
      ],
    },

    /* ---------- ambient motion ---------- */
    { id: "flameDance", kind: "idle", target: "flameDance", motion: "sway", amplitude: 3.5, period: [1.6, 2.6] },
    { id: "lightFlicker", kind: "idle", target: "lightFlicker", motion: "twinkle", min: 0.84, period: [0.9, 1.7] },
    { id: "flameNervous", kind: "idle", target: "flameNerves", motion: "jitter", amplitude: 9, period: 1, when: { pace: [-1, -0.2] } },
    { id: "flameNervousFlicker", kind: "idle", target: "flameNerves", motion: "flicker", min: 0.45, period: [0.35, 0.9], when: { pace: [-1, -0.2] } },
    { id: "lightNervous", kind: "idle", target: "lightNerves", motion: "flicker", min: 0.55, period: [0.35, 0.9], when: { pace: [-1, -0.2] } },
    { id: "finaleBreath", kind: "idle", target: "finaleBreath", motion: "pulse", amplitude: 0.06, period: [2.4, 3.2] },
    { id: "winStars", kind: "idle", target: "winStar", motion: "twinkle", min: 0.25, period: [2, 4] },

    /* ---------- particles ---------- */
    {
      id: "bubbles",
      kind: "particles",
      emitter: { shape: "ring", colors: ["#c9fff6", "#e2d6ff", "#9ff5e8"], speed: [5, 14], angle: -90, spread: 24, gravity: -9, drag: 0.85, life: [3, 6], size: [1.1, 2.6], wobble: 5, wobbleSpeed: 3, opacity: 0.75, confine: { fill: "liquid", margin: 1 } },
      continuous: { rate: { driver: "progress", range: [1.2, 7] }, when: "always", area: [198, 150, 64, 104] },
    },
    {
      id: "bubbleBurst",
      kind: "particles",
      emitter: { shape: "ring", colors: ["#c9fff6", "#e2d6ff", "#ffffff"], count: [12, 16], speed: [14, 38], angle: -90, spread: 60, gravity: -26, drag: 0.6, life: [1.4, 2.8], size: [1.2, 3], wobble: 7, wobbleSpeed: 4, opacity: 0.9, confine: { fill: "liquid", margin: 1 } },
    },
    {
      id: "markGlint",
      kind: "particles",
      emitter: { shape: "star", colors: ["#fff1c9", "#9ff5e8"], count: 6, speed: [10, 30], spread: 360, gravity: -6, drag: 0.4, life: [0.5, 0.9], size: [2.5, 4.5], sizeEnd: 0.3, spin: [40, 160], blend: "add" },
    },
    {
      id: "neckSparkles",
      kind: "particles",
      emitter: { shape: "star", colors: ["#fff1c9", "#9ff5e8", "#c9b3ff", "#ffcf8a"], count: 44, speed: [40, 150], angle: -90, spread: 80, gravity: 70, drag: 0.5, life: [0.8, 1.7], size: [2.5, 5.5], sizeEnd: 0.2, spin: [60, 240], blend: "add" },
    },
    {
      id: "vapour",
      kind: "particles",
      emitter: { shape: "spark", colors: ["#9ff5e8", "#c9b3ff", "#fff1c9"], speed: [6, 18], angle: -90, spread: 40, gravity: -10, drag: 0.8, life: [1.4, 2.6], size: [1.4, 2.4], sizeEnd: 0.3, wobble: 8, blend: "add", opacity: 0.85 },
      continuous: { rate: 6, when: "finale", area: [CX - 8, NECK_TOP - 10, 16, 4] },
    },
    {
      id: "motes",
      kind: "particles",
      emitter: { shape: "circle", colors: ["#ffd9a0"], speed: [2, 6], angle: -90, spread: 120, gravity: -1, drag: 0.95, life: [5, 8], size: [0.8, 1.6], opacity: 0.45, wobble: 5, wobbleSpeed: 1.1 },
      continuous: { rate: 0.9, when: "always", area: [280, 80, 160, 160] },
    },
  ],
  onStepComplete: [
    { type: "particles", emitter: "bubbleBurst", at: "fill", area: [198, 120, 64, 134], delay: 0.15 },
    { type: "particles", emitter: "markGlint", at: "element", delay: 0.35 },
    { type: "glow", target: "element", peak: 1, duration: 1, delay: 0.3 },
  ],
  onStepUndo: [{ type: "particles", emitter: "bubbleBurst", at: "fill", area: [198, 150, 64, 104], count: 5 }],
  milestones: [
    {
      at: 0.5,
      effects: [
        { type: "glow", target: "pulseGlow", peak: 0.9, duration: 1.8 },
        { type: "flash", color: "#9ff5e8", peak: 0.06, duration: 1 },
        { type: "particles", emitter: "markGlint", at: "point", point: [CX, CY], count: 14, delay: 0.2 },
      ],
    },
  ],
  finale: {
    duration: 2.6,
    effects: [
      { type: "glow", target: "pulseGlow", peak: 1, duration: 2.2 },
      { type: "particles", emitter: "neckSparkles", at: "point", point: [CX, NECK_TOP - 8], delay: 0.15 },
      { type: "particles", emitter: "neckSparkles", at: "point", point: [CX, NECK_TOP - 8], count: 20, delay: 0.55 },
      { type: "flash", color: "#c9b3ff", peak: 0.1, duration: 1.2, delay: 0.1 },
      { type: "pulse", target: "scene", scale: 1.012, duration: 0.8, delay: 0.1 },
    ],
  },
};

writeFileSync(new URL("../potion-jar.json", import.meta.url), JSON.stringify(theme, null, 2) + "\n");
console.log("potion-jar.json written");

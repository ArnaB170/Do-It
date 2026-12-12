/** Cells: repeated sub-elements of a per-step element (windows, leaves, coins), split among the slot's steps. */
import type { CellSpec } from "./schema";
import { num, type Vars } from "./expr";
import { lerp, mulberry32, rand, type Pt } from "./math";

export interface Cell {
  index: number;
  vars: Vars;
  /** Position in the reveal cascade (0 = first). */
  rank: number;
  /** Index into the slot's step list that owns this cell, or -1 if it never turns on. */
  owner: number;
}

const MAX_CELLS = 200;

export function computeCells(spec: CellSpec, slotVars: Vars, stepCount: number, seed: number): Cell[] {
  const a = spec.arrange;
  const raw: { cx: number; cy: number; cw: number; ch: number; col: number; row: number }[] = [];

  if (a.type === "grid") {
    const ax = num(a.area[0], slotVars), ay = num(a.area[1], slotVars), aw = num(a.area[2], slotVars), ah = num(a.area[3], slotVars);
    const cols = Math.max(0, Math.floor((aw + a.gapX) / (a.cellW + a.gapX)));
    const rows = Math.max(0, Math.floor((ah + a.gapY) / (a.cellH + a.gapY)));
    const usedW = cols * a.cellW + Math.max(0, cols - 1) * a.gapX;
    const usedH = rows * a.cellH + Math.max(0, rows - 1) * a.gapY;
    const ox = ax + (aw - usedW) / 2, oy = ay + (ah - usedH) / 2;
    outer: for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (raw.length >= MAX_CELLS) break outer;
        raw.push({ cx: ox + col * (a.cellW + a.gapX) + a.cellW / 2, cy: oy + row * (a.cellH + a.gapY) + a.cellH / 2, cw: a.cellW, ch: a.cellH, col, row });
      }
    }
  } else if (a.type === "scatter") {
    const cx = num(a.center[0], slotVars), cy = num(a.center[1], slotVars);
    const rx = num(a.radius[0], slotVars), ry = num(a.radius[1], slotVars);
    const rng = mulberry32(seed);
    const pts: Pt[] = [];
    const pick = (): Pt => {
      for (let g = 0; g < 50; g++) {
        const x = rng() * 2 - 1, y = rng() * 2 - 1;
        if (x * x + y * y <= 1) return [cx + x * rx, cy + y * ry];
      }
      return [cx, cy];
    };
    for (let i = 0; i < Math.min(a.count, MAX_CELLS); i++) {
      let best = pick(), bestD = -1;
      for (let c = 0; c < 8; c++) {
        const cand = c === 0 ? best : pick();
        const d = pts.reduce((m, p) => Math.min(m, Math.hypot(p[0] - cand[0], p[1] - cand[1])), Infinity);
        if (d > bestD) { best = cand; bestD = d; }
        if (a.minDistance !== undefined && d >= a.minDistance) break;
      }
      pts.push(best);
      raw.push({ cx: best[0], cy: best[1], cw: 0, ch: 0, col: i, row: 0 });
    }
  } else {
    const fx = num(a.from[0], slotVars), fy = num(a.from[1], slotVars), tx = num(a.to[0], slotVars), ty = num(a.to[1], slotVars);
    const len = Math.hypot(tx - fx, ty - fy) || 1;
    const nx = -(ty - fy) / len, ny = (tx - fx) / len;
    for (let i = 0; i < Math.min(a.count, MAX_CELLS); i++) {
      const t = a.count === 1 ? 0.5 : i / (a.count - 1);
      const j = (rand(seed, i, 5) - 0.5) * 2 * a.jitter;
      raw.push({ cx: lerp(fx, tx, t) + nx * j, cy: lerp(fy, ty, t) + ny * j, cw: 0, ch: 0, col: i, row: 0 });
    }
  }

  const n = raw.length;
  const cells: Cell[] = raw.map((c, i) => ({
    index: i,
    rank: 0,
    owner: -1,
    vars: { ...slotVars, cx: c.cx, cy: c.cy, cw: c.cw, ch: c.ch, col: c.col, row: c.row, ci: i, cn: n, cr: rand(seed, i, 1), cr2: rand(seed, i, 2), cr3: rand(seed, i, 3) },
  }));

  // Cascade order
  const centroid = cells.reduce((s, c) => [s[0] + c.vars.cx / n, s[1] + c.vars.cy / n], [0, 0]);
  const key = (c: Cell): number => {
    switch (spec.order) {
      case "random": return c.vars.cr2;
      case "bottomUp": return -c.vars.cy * 1000 + c.vars.cx;
      case "topDown": return c.vars.cy * 1000 + c.vars.cx;
      case "centerOut": return Math.hypot(c.vars.cx - centroid[0], c.vars.cy - centroid[1]);
      default: return c.index;
    }
  };
  const sorted = cells.slice().sort((p, q) => key(p) - key(q));
  sorted.forEach((c, rank) => (c.rank = rank));

  // Split eligible cells among the slot's steps, in cascade order
  const eligible = sorted.filter((c) => c.vars.cr < spec.onRatio || spec.onRatio >= 1);
  if (stepCount > 0) {
    eligible.forEach((c, k) => (c.owner = Math.min(stepCount - 1, Math.floor((k * stepCount) / eligible.length))));
  }
  return cells;
}

/** Layout rules: where each per-step element (slot) goes. Pure functions of (rule, slotCount, seed). */
import type { LayoutRule } from "./schema";
import { clamp, hashStr, lerp, makeSampler, mulberry32, rand, type Pt, type SlotTransform } from "./math";
import type { Vars } from "./expr";

export interface LayoutSlot {
  index: number;
  transform: SlotTransform;
  /** Variables available to the element template's expressions. */
  vars: Vars;
}

export function computeLayout(rule: LayoutRule, n: number, seed: number, layerHash: number, weights?: number[], keys?: string[]): LayoutSlot[] {
  const r = (i: number, k: number) => rand(seed, layerHash, i, k);
  const base = (i: number): Vars => ({ i, n, r: r(i, 1), r2: r(i, 2), r3: r(i, 3), t: 0, w: 0, h: 0, len: 100, side: 1, depth: 0 });
  const out: LayoutSlot[] = [];
  if (n <= 0) return out;

  switch (rule.type) {
    case "tree": {
      const sampler = makeSampler(rule.spine as Pt[], true);
      const [t0, t1] = rule.tRange;
      for (let i = 0; i < n; i++) {
        const v = base(i);
        const t = n === 1 ? (t0 + t1) / 2 : lerp(t0, t1, i / (n - 1));
        const p = sampler.at(t);
        const side: 1 | -1 = (i % 2 === 0) === (rule.startSide === "left") ? -1 : 1;
        const halfW = (lerp(rule.trunkWidth[0], rule.trunkWidth[1], t) / 2) * 0.7;
        const elev = lerp(rule.elevation[0], rule.elevation[1], t) + (v.r - 0.5) * 2 * rule.angleJitter;
        const len = Math.max(4, lerp(rule.length[0], rule.length[1], t) * (1 + (v.r2 - 0.5) * 2 * rule.lengthJitter));
        out.push({
          index: i,
          transform: { x: p.x + side * halfW, y: p.y, rotate: -elev, scale: len / 100, flip: side },
          vars: { ...v, t, len, side, depth: t },
        });
      }
      return out;
    }

    case "grid": {
      const [ax, ay, aw, ah] = rule.area;
      if (rule.columns === "auto") {
        const weights = Array.from({ length: n }, (_, i) => 1 + (r(i, 7) - 0.5) * 2 * rule.widthJitter);
        const sum = weights.reduce((a, b) => a + b, 0);
        const usable = Math.max(1, aw - rule.gap * (n - 1));
        let x = ax;
        for (let i = 0; i < n; i++) {
          const v = base(i);
          const w = (weights[i] / sum) * usable;
          const [h0, h1] = rule.height ?? [ah, ah];
          // alternate tall/short neighbours a little so skylines read well
          const k = clamp(r(i, 8) * 0.75 + (i % 2) * 0.25, 0, 1);
          const h = Math.min(ah, lerp(h0, h1, k));
          out.push({ index: i, transform: { x, y: ay + ah - h, rotate: 0, scale: 1, flip: 1 }, vars: { ...v, w, h, t: n === 1 ? 0.5 : i / (n - 1) } });
          x += w + rule.gap;
        }
      } else {
        const cols = rule.columns;
        const rows = Math.ceil(n / cols);
        const rg = rule.rowGap ?? rule.gap;
        const w = (aw - rule.gap * (cols - 1)) / cols;
        const h = (ah - rg * (rows - 1)) / rows;
        for (let i = 0; i < n; i++) {
          const v = base(i);
          const c = i % cols, row = Math.floor(i / cols);
          out.push({ index: i, transform: { x: ax + c * (w + rule.gap), y: ay + row * (h + rg), rotate: 0, scale: 1, flip: 1 }, vars: { ...v, w, h, t: n === 1 ? 0.5 : i / (n - 1) } });
        }
      }
      return out;
    }

    case "scatter": {
      // Best-candidate sampling; point i never depends on n, so adding steps never moves earlier slots.
      const [ax, ay, aw, ah] = rule.area;
      const rng = mulberry32(seed * 7919 + layerHash);
      const pick = (): Pt => {
        for (;;) {
          const x = rng(), y = rng();
          if (rule.shape === "rect" || (x - 0.5) ** 2 + (y - 0.5) ** 2 <= 0.25) return [ax + x * aw, ay + y * ah];
        }
      };
      const pts: Pt[] = [];
      if (rule.keyBy === "step" && keys) {
        // A fixed pool of well-spaced points (best-candidate; point k never depends on the pool size
        // or on the steps). Each step hashes to a pool index and probes forward to the first free
        // point, earlier steps first. A step keeps its point across reloads and when steps are added;
        // it can only move if it had collided with a removed or reordered step.
        // Pool points are at least minDistance apart (Poisson-disc style), so spacing never depends on
        // which steps exist. If the area cannot hold enough, the rest are best-effort spaced.
        const MAX_POOL = 64;
        const pool: Pt[] = [];
        const minD = rule.minDistance ?? 0;
        for (let tries = 0; tries < 3000 && pool.length < MAX_POOL; tries++) {
          const cand = pick();
          if (pool.every((p) => Math.hypot(p[0] - cand[0], p[1] - cand[1]) >= minD)) pool.push(cand);
        }
        while (pool.length < Math.max(n, 1)) {
          let best: Pt = pick(), bestD = -1;
          for (let c = 0; c < 24; c++) {
            const cand = c === 0 ? best : pick();
            const d = pool.reduce((m, p) => Math.min(m, Math.hypot(p[0] - cand[0], p[1] - cand[1])), Infinity);
            if (d > bestD) { best = cand; bestD = d; }
          }
          pool.push(best);
        }
        const POOL = pool.length;
        const taken = new Set<number>();
        const placed = new Map<number, Pt>();
        // Earlier steps have priority, so appending a step never moves existing ones.
        for (let i = 0; i < n; i++) {
          const h = hashStr(`${seed}:${keys[i] ?? i}`);
          let pick2 = -1;
          for (let step = 0; step < POOL; step++) {
            const k = (h + step) % POOL;
            if (taken.has(k)) continue;
            pick2 = k;
            break;
          }
          if (pick2 < 0) pick2 = Array.from({ length: POOL }, (_, k) => k).find((k) => !taken.has(k)) ?? 0;
          taken.add(pick2);
          placed.set(i, pool[pick2]);
        }
        for (let i = 0; i < n; i++) {
          const p = placed.get(i)!;
          const v = base(i);
          const kh = hashStr(keys[i] ?? String(i));
          v.r = rand(seed, kh, 1); v.r2 = rand(seed, kh, 2); v.r3 = rand(seed, kh, 3);
          out.push({ index: i, transform: { x: p[0], y: p[1], rotate: lerp(rule.rotate[0], rule.rotate[1], v.r2), scale: lerp(rule.scale[0], rule.scale[1], v.r), flip: 1 }, vars: { ...v, t: n === 1 ? 0.5 : i / (n - 1) } });
        }
        return out;
      }
      for (let i = 0; i < n; i++) {
        let best: Pt = pick(), bestD = -1;
        for (let c = 0; c < 12; c++) {
          const cand = c === 0 ? best : pick();
          const d = pts.reduce((m, p) => Math.min(m, Math.hypot(p[0] - cand[0], p[1] - cand[1])), Infinity);
          if (d > bestD) { best = cand; bestD = d; }
          if (rule.minDistance !== undefined && d >= rule.minDistance * 1.6) break;
        }
        pts.push(best);
        const v = base(i);
        const scale = lerp(rule.scale[0], rule.scale[1], v.r);
        const rot = lerp(rule.rotate[0], rule.rotate[1], v.r2);
        out.push({ index: i, transform: { x: best[0], y: best[1], rotate: rot, scale, flip: 1 }, vars: { ...v, t: n === 1 ? 0.5 : i / (n - 1) } });
      }
      return out;
    }

    case "path": {
      const s = makeSampler(rule.points as Pt[], rule.smooth);
      const ws = Array.from({ length: n }, (_, i) => (weights && weights[i] > 0 ? weights[i] : weights ? 0 : 1));
      const total = ws.reduce((a, b) => a + b, 0) || 1;
      let cum = 0;
      for (let i = 0; i < n; i++) {
        cum += ws[i];
        const t = rule.spacing === "ends" ? (n === 1 ? 0.5 : i / (n - 1)) : rule.spacing === "cumulative" ? cum / total : (i + 0.5) / n;
        const p = s.at(t);
        out.push({ index: i, transform: { x: p.x, y: p.y, rotate: rule.orient ? p.angle : 0, scale: 1, flip: 1 }, vars: { ...base(i), t } });
      }
      return out;
    }
  }
}

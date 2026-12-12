/**
 * Pure per-frame-independent calculations that renderers apply: binding values, fill levels,
 * path-follower targets, continuous emitter rates, events between two states.
 */
import type { Binding, FillLayer, Milestone, ParticlesLayer, PathFollowerLayer, ThemeConfig } from "./schema";
import type { Derived } from "./derive";
import { clamp, invLerp, lerp, mixColor } from "./math";
import type { z } from "zod";

/** Value of a timeReactive binding at driver value x (linear between stops, clamped outside). */
export function evaluateStops(b: Pick<Binding, "stops">, x: number): number | string {
  const st = b.stops;
  if (x <= st[0][0]) return st[0][1];
  if (x >= st[st.length - 1][0]) return st[st.length - 1][1];
  for (let i = 1; i < st.length; i++) {
    if (x <= st[i][0]) {
      const [x0, v0] = st[i - 1], [x1, v1] = st[i];
      const t = invLerp(x0, x1, x);
      if (typeof v0 === "number" && typeof v1 === "number") return lerp(v0, v1, t);
      return mixColor(String(v0), String(v1), t);
    }
  }
  return st[st.length - 1][1];
}

/** Fill level 0–1 for the current progress. */
export const fillLevel = (layer: FillLayer, progress: number) => clamp(lerp(layer.range[0], layer.range[1], progress), 0, 1);

/** Offset (scene units) that moves the fill paint so that `level` of the region is covered. */
export function fillOffset(layer: FillLayer, level: number): { x: number; y: number } {
  const [, , w, h] = layer.bounds;
  const off = 1 - level;
  const out = { x: 0, y: 0 };
  if (layer.direction === "up") out.y = h * off + (layer.mode === "liquid" && layer.wave ? layer.wave.amplitude * 2 * off : 0);
  if (layer.direction === "down") out.y = -h * off;
  if (layer.direction === "right") out.x = -w * off;
  if (layer.direction === "left") out.x = w * off;
  return out;
}

/** Surface y (scene units) of an upward fill whose paint is currently offset by `offsetY`. */
export function fillSurfaceY(layer: FillLayer, offsetY: number): number {
  const A = layer.mode === "liquid" && layer.wave ? layer.wave.amplitude : 0;
  return layer.bounds[1] - A + offsetY;
}

/** Fill opacity in glow mode. */
export const fillGlowOpacity = (layer: FillLayer, progress: number) => lerp(layer.opacityRange[0], layer.opacityRange[1], progress);

/** Path position 0–1 for a pathFollower. */
export const followerT = (layer: PathFollowerLayer, d: Derived) => clamp(invLerp(layer.range[0], layer.range[1], d[layer.driver]), 0, 1);

/** Particles per second for a continuous emitter right now (0 = off). */
export function continuousRate(layer: ParticlesLayer, d: Derived): number {
  const r = layer.continuous?.rate;
  if (r === undefined) return 0;
  return typeof r === "number" ? r : lerp(r.range[0], r.range[1], clamp(d[r.driver], 0, 1));
}

export interface SceneEvents {
  /** Step ids that went from not done → done. */
  completed: string[];
  /** Step ids that went from done → not done. */
  undone: string[];
  /** Milestones whose threshold progress crossed upwards (not when the same change finished everything). */
  milestones: z.infer<typeof Milestone>[];
  /** All steps just became done. */
  finale: boolean;
}

/** What happened between two states. Renderers turn this into effects. */
export function diffEvents(prev: Derived, cur: Derived, theme: Pick<ThemeConfig, "milestones">): SceneEvents {
  const completed: string[] = [], undone: string[] = [];
  for (const id of Object.keys(cur.stepDone)) {
    if (!(id in prev.stepDone)) continue;
    if (!prev.stepDone[id] && cur.stepDone[id]) completed.push(id);
    if (prev.stepDone[id] && !cur.stepDone[id]) undone.push(id);
  }
  const milestones = theme.milestones.filter((m) => prev.progress < m.at && cur.progress >= m.at && !cur.finale);
  return { completed, undone, milestones, finale: !prev.finale && cur.finale };
}

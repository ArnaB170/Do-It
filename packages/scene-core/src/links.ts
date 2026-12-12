/** Geometry and visibility rules for `links` layers (lines between per-step elements). */
import type { LinksLayer } from "./schema";
import type { SlotInfo } from "./slots";
import { applySlotTransform, type Pt } from "./math";

export interface LinkInfo {
  /** Stable key: "<fromSlot>><toSlot>". */
  key: string;
  /** Start point (after trim) in scene units. */
  from: Pt;
  /** Rotation in degrees; the link is drawn along local +x. */
  angle: number;
  /** Length after trimming both ends. */
  len: number;
  /** Visible while `from` and `to` slots are done and none of `between` are. */
  when: { link: [string, string, string[]] };
}

/**
 * One candidate link per ordered pair (j < i). Exactly the "previous done" links are visible
 * at any time, so links can enter/exit with transitions instead of mounting/unmounting.
 */
export function computeLinks(layer: LinksLayer, slots: SlotInfo[]): LinkInfo[] {
  const real = slots.filter((s) => !s.filler);
  const pts = real.map((s) => applySlotTransform(s.transform, layer.anchor[0], layer.anchor[1]));
  const out: LinkInfo[] = [];
  for (let i = 1; i < real.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      const dist = Math.hypot(bx - ax, by - ay);
      const len = dist - layer.trim[0] - layer.trim[1];
      if (len <= 0.5) continue;
      const ux = (bx - ax) / dist, uy = (by - ay) / dist;
      out.push({
        key: `${real[j].key}>${real[i].key}`,
        from: [ax + ux * layer.trim[0], ay + uy * layer.trim[0]],
        angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
        len,
        when: { link: [real[j].key, real[i].key, real.slice(j + 1, i).map((s) => s.key)] },
      });
    }
  }
  return out;
}

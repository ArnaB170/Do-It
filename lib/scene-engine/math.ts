/** Deterministic randomness, interpolation and polyline geometry. */

export type Pt = [number, number];

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable random in [0,1) from any number of integer keys. */
export function rand(...keys: number[]): number {
  let h = 0x9e3779b9;
  for (const k of keys) {
    h ^= Math.imul((k | 0) + 0x7f4a7c15, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => (a === b ? (x >= b ? 1 : 0) : (x - a) / (b - a));

/** Catmull-Rom resample of a polyline (smooth curve through the points). */
export function smoothPolyline(pts: Pt[], perSeg = 16): Pt[] {
  if (pts.length < 3) return pts.slice();
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export interface PathSampler {
  length: number;
  at(t: number): { x: number; y: number; angle: number };
  points: Pt[];
}

/** Arc-length parameterised sampler over a polyline. */
export function makeSampler(raw: Pt[], smooth: boolean): PathSampler {
  const pts = smooth ? smoothPolyline(raw) : raw.slice();
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = cum[cum.length - 1] || 1;
  return {
    length,
    points: pts,
    at(t: number) {
      const d = clamp(t, 0, 1) * length;
      let lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < d) lo = mid; else hi = mid;
      }
      const seg = cum[hi] - cum[lo] || 1;
      const k = (d - cum[lo]) / seg;
      const a = pts[lo], b = pts[hi];
      return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
    },
  };
}

export interface SlotTransform {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  flip: 1 | -1;
}

/** Map an element-local point to scene coordinates (translate · flipX · rotate · scale). */
export function applySlotTransform(t: SlotTransform, lx: number, ly: number): Pt {
  const sx = lx * t.scale, sy = ly * t.scale;
  const r = (t.rotate * Math.PI) / 180;
  const rx = sx * Math.cos(r) - sy * Math.sin(r);
  const ry = sx * Math.sin(r) + sy * Math.cos(r);
  return [t.x + t.flip * rx, t.y + ry];
}

/* Colour helpers for bindings ------------------------------------------------ */

export function parseColor(c: string): [number, number, number, number] | null {
  const s = c.trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    if (p.length >= 3) return [p[0], p[1], p[2], p[3] ?? 1];
  }
  return null;
}

export function mixColor(a: string, b: string, t: number): string {
  const ca = parseColor(a), cb = parseColor(b);
  if (!ca || !cb) return t < 0.5 ? a : b;
  const r = Math.round(lerp(ca[0], cb[0], t)), g = Math.round(lerp(ca[1], cb[1], t)), bl = Math.round(lerp(ca[2], cb[2], t));
  const al = lerp(ca[3], cb[3], t);
  return al >= 0.999 ? `rgb(${r},${g},${bl})` : `rgba(${r},${g},${bl},${al.toFixed(3)})`;
}

/** Resolves config paint strings to concrete colour / gradient references. */
import { interp, type Vars } from "./expr";

const COLOR_FN = /^(rgba?|hsla?)\([\d\s.,%+-]+\)$/i;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * "#hex" | "rgba()" | "$n" (palette) | "gradient:id" | "none".
 * Gradients resolve to `url(#<prefix>-g-<id>)`; renderers define gradients under that id.
 * Anything unrecognised resolves to "none".
 */
export function resolvePaint(raw: string | undefined, palette: string[], prefix: string, vars: Vars): string | undefined {
  if (raw === undefined) return undefined;
  const s = interp(raw, vars).trim();
  if (s === "none" || s === "transparent") return s;
  if (s.startsWith("$")) {
    const i = Math.floor(parseFloat(s.slice(1)));
    if (Number.isFinite(i) && palette.length) return palette[((i % palette.length) + palette.length) % palette.length];
    return palette[0] ?? "none";
  }
  if (s.startsWith("gradient:")) {
    const id = s.slice(9);
    return /^[a-zA-Z][\w-]{0,47}$/.test(id) ? `url(#${prefix}-g-${id})` : "none";
  }
  if (HEX.test(s) || COLOR_FN.test(s)) return s;
  return "none";
}

/** A paint usable where gradients are not (particles, CSS colours): falls back to palette[0]. */
export function solidPaint(raw: string, palette: string[]): string {
  const p = resolvePaint(raw, palette, "x", {});
  return !p || p === "none" || p.startsWith("url(") ? palette[0] : p;
}

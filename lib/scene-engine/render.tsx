/**
 * Declarative SVG rendering of config nodes. React owns structure and static attributes;
 * the runtime (runtime.ts) owns everything that animates: `transform` and `opacity` on
 * wrappers marked with data-* attributes. React never writes those, so the two never fight.
 */
import { Fragment, createElement, type ReactNode, type SVGProps } from "react";
import type { Defs, Enter, StaticTransform, SvgNode } from "./schema";
import { interp, num, evalExpr, type Vars } from "./expr";
import { hashStr, rand } from "./math";
import { LIMITS } from "./limits";

export interface RenderCtx {
  prefix: string;
  palette: string[];
  vars: Vars;
  seed: number;
  /** Slot this subtree belongs to (slot-state conditions). */
  slotKey?: string;
  /** Idle layer id: top-level nodes of an idle layer are its targets. */
  idleOwn?: string;
  /** Returns data-bind refs for a node with these tags (timeReactive layers). */
  bindFor?: (tags: string[]) => string | undefined;
  /** Shared countdown of SVG elements this render may still create (LIMITS.renderedNodes). */
  budget?: { left: number; warned: boolean };
  /** Group nesting depth. */
  depth?: number;
  /** Values for {{placeholders}} in text nodes. */
  text?: Partial<Record<"title", string>>;
}

export const FONT_STACKS = {
  serif: 'var(--ps-font-serif, "Cormorant Garamond", "Cormorant", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif)',
  sans: "var(--ps-font-sans, var(--font-geist-sans, system-ui, sans-serif))",
  mono: "var(--ps-font-mono, var(--font-geist-mono, ui-monospace, monospace))",
} as const;

/** Fills {{name}} / {{name|fallback}} from ctx.text; the result is plain text. */
export function fillText(template: string, values: RenderCtx["text"]): string {
  return template.replace(/\{\{\s*([a-zA-Z]+)\s*(?:\|([^{}|]*))?\}\}/g, (_, name: string, fallback?: string) => {
    const v = values?.[name as "title"];
    const clean = v ? toPlainText(v, LIMITS.textLength) : "";
    return clean || (fallback ?? "").trim();
  });
}

export const newBudget = () => ({ left: LIMITS.renderedNodes, warned: false });

/**
 * Text from configs or step labels that reaches the page. React renders it as a text node or
 * an escaped attribute value — never as HTML. This also strips control characters and caps length.
 */
export function toPlainText(value: unknown, max: number = LIMITS.stepLabel): string {
  const s = String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

const COLOR_FN = /^(rgba?|hsla?)\([\d\s.,%+-]+\)$/i;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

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

export const fmtN = (x: number) => (Math.round(x * 1000) / 1000).toString();

export function staticTransform(t: StaticTransform, v: Vars): string | undefined {
  const x = num(t.x, v), y = num(t.y, v), r = num(t.rotate, v);
  const s = num(t.scale, v, 1), sx = num(t.scaleX, v, 1) * s, sy = num(t.scaleY, v, 1) * s;
  const parts: string[] = [];
  if (x || y) parts.push(`translate(${fmtN(x)} ${fmtN(y)})`);
  if (r) parts.push(`rotate(${fmtN(r)})`);
  if (sx !== 1 || sy !== 1) parts.push(`scale(${fmtN(sx)} ${fmtN(sy)})`);
  return parts.length ? parts.join(" ") : undefined;
}

export function enterAttr(e: Enter | undefined, v: Vars): string {
  const base = e ?? { type: "fade" as const };
  const delay = Math.min(LIMITS.effectDelay, Math.max(0, num(base.delay, v, 0)));
  return JSON.stringify({ ...base, delay });
}

const tagsOf = (n: SvgNode) => (n.tag ? (Array.isArray(n.tag) ? n.tag : [n.tag]) : []);

export function renderNodes(nodes: SvgNode[] | undefined, ctx: RenderCtx, keyBase: string): ReactNode[] {
  if (!nodes) return [];
  const out: ReactNode[] = [];
  if ((ctx.depth ?? 0) > LIMITS.nodeDepth) return out;
  nodes.forEach((n, i) => {
    const key = `${keyBase}.${i}`;
    if (n.repeat) {
      const rs = n.repeat.seed ?? hashStr(key);
      for (let k = 0; k < n.repeat.count; k++) {
        const vars = { ...ctx.vars, k, kn: n.repeat.count, rk: rand(ctx.seed, rs, k, 1), rk2: rand(ctx.seed, rs, k, 2), rk3: rand(ctx.seed, rs, k, 3) };
        const el = renderOne(n, { ...ctx, vars }, `${key}~${k}`);
        if (el) out.push(el);
      }
    } else {
      const el = renderOne(n, ctx, key);
      if (el) out.push(el);
    }
  });
  return out;
}

function renderOne(n: SvgNode, ctx: RenderCtx, key: string): ReactNode {
  const v = ctx.vars;
  if (n.if !== undefined && !evalExpr(n.if, v)) return null;
  const b = ctx.budget;
  if (b) {
    if (b.left <= 0) {
      if (!b.warned) { b.warned = true; console.warn(`[scene-engine] more than ${LIMITS.renderedNodes} SVG elements; the rest are not drawn`); }
      return null;
    }
    b.left--;
  }
  const tags = tagsOf(n);
  const a: Record<string, unknown> = {};
  const fill = resolvePaint(n.fill, ctx.palette, ctx.prefix, v);
  if (fill) a.fill = fill;
  const stroke = resolvePaint(n.stroke, ctx.palette, ctx.prefix, v);
  if (stroke) a.stroke = stroke;
  if (n.strokeWidth !== undefined) a.strokeWidth = num(n.strokeWidth, v);
  if (n.strokeLinecap) a.strokeLinecap = n.strokeLinecap;
  if (n.strokeLinejoin) a.strokeLinejoin = n.strokeLinejoin;
  if (n.strokeDasharray) a.strokeDasharray = n.strokeDasharray;
  if (n.opacity !== undefined) a.opacity = fmtN(num(n.opacity, v, 1));
  if (n.filter) a.filter = `url(#${ctx.prefix}-f-${n.filter})`;
  if (n.blend && n.blend !== "normal") a.style = { mixBlendMode: n.blend };
  if (tags.length) a["data-tag"] = tags.join(" ");
  if (ctx.idleOwn) a["data-idle-own"] = ctx.idleOwn;
  const bind = ctx.bindFor?.(tags);
  if (bind) a["data-bind"] = bind;
  let ox: number | undefined, oy: number | undefined;
  if (n.origin) {
    ox = num(n.origin[0], v);
    oy = num(n.origin[1], v);
    a["data-ox"] = ox;
    a["data-oy"] = oy;
  }

  let el: ReactNode;
  const innerCtx = { ...ctx, idleOwn: undefined, depth: (ctx.depth ?? 0) + 1 };
  switch (n.type) {
    case "path": el = createElement("path", { ...a, d: interp(n.d, v) }); break;
    case "rect":
      el = createElement("rect", { ...a, x: num(n.x, v), y: num(n.y, v), width: Math.max(0, num(n.w, v)), height: Math.max(0, num(n.h, v)), rx: n.rx !== undefined ? num(n.rx, v) : undefined });
      break;
    case "circle": el = createElement("circle", { ...a, cx: num(n.cx, v), cy: num(n.cy, v), r: Math.max(0, num(n.r, v)) }); break;
    case "ellipse": el = createElement("ellipse", { ...a, cx: num(n.cx, v), cy: num(n.cy, v), rx: Math.max(0, num(n.rx, v)), ry: Math.max(0, num(n.ry, v)) }); break;
    case "polygon": el = createElement("polygon", { ...a, points: interp(n.points, v) }); break;
    case "line": el = createElement("line", { ...a, x1: num(n.x1, v), y1: num(n.y1, v), x2: num(n.x2, v), y2: num(n.y2, v) }); break;
    case "group": el = createElement("g", a as SVGProps<SVGGElement>, ...renderNodes(n.children, innerCtx, key)); break;
    case "text": {
      const content = toPlainText(fillText(n.text, ctx.text), LIMITS.textLength);
      el = createElement(
        "text",
        {
          ...a,
          x: num(n.x, v),
          y: num(n.y, v),
          fontSize: Math.max(1, num(n.size, v, 12)),
          fontFamily: FONT_STACKS[n.font ?? "sans"],
          fontWeight: n.weight,
          fontStyle: n.italic ? "italic" : undefined,
          letterSpacing: n.letterSpacing,
          textAnchor: n.anchor ?? "middle",
          dominantBaseline: "middle",
        },
        content,
      );
      break;
    }
  }

  if (n.visibleWhen !== undefined) {
    el = (
      <g
        data-when={JSON.stringify(n.visibleWhen)}
        data-enter={enterAttr(n.enter, v)}
        data-slot={ctx.slotKey}
        data-ox={ox}
        data-oy={oy}
        style={HIDDEN}
      >
        {el}
      </g>
    );
  }
  const tf = n.transform ? staticTransform(n.transform, v) : undefined;
  if (tf) el = <g transform={tf}>{el}</g>;
  return <Fragment key={key}>{el}</Fragment>;
}

/** Initial style of runtime-managed wrappers. Constant objects so React never rewrites them. */
export const HIDDEN = { opacity: 0 } as const;

export function renderDefs(defs: Defs, palette: string[], prefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  for (const g of defs.gradients) {
    const id = `${prefix}-g-${g.id}`;
    const units = g.units === "user" ? "userSpaceOnUse" : "objectBoundingBox";
    const stops = g.stops.map((s, i) => (
      <stop key={i} offset={s.offset} stopColor={resolvePaint(s.color, palette, prefix, {})} stopOpacity={s.opacity ?? 1} />
    ));
    out.push(
      g.type === "linear" ? (
        <linearGradient key={id} id={id} gradientUnits={units} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>{stops}</linearGradient>
      ) : (
        <radialGradient key={id} id={id} gradientUnits={units} cx={g.cx} cy={g.cy} r={g.r} fx={g.fx} fy={g.fy}>{stops}</radialGradient>
      ),
    );
  }
  for (const f of defs.filters) {
    const id = `${prefix}-f-${f.id}`;
    out.push(
      f.type === "blur" ? (
        <filter key={id} id={id} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={f.stdDeviation} /></filter>
      ) : (
        <filter key={id} id={id} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation={f.stdDeviation} result="b" />
          {f.color && <feFlood floodColor={resolvePaint(f.color, palette, prefix, {})} result="c" />}
          {f.color && <feComposite in="c" in2="b" operator="in" result="b" />}
          <feComponentTransfer in="b" result="b2"><feFuncA type="linear" slope={f.strength} /></feComponentTransfer>
          <feMerge><feMergeNode in="b2" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      ),
    );
  }
  return out;
}

/**
 * ThemeConfig schema.
 *
 * A theme is pure data. Everything a scene can do is expressed through the
 * primitives below and rendered by the shared engine. If a theme needs a new
 * capability, extend this schema and the engine; never special-case a theme.
 */
import { z } from "zod";
import { LIMITS as L } from "./limits";
import { checkExpr, checkInterpolated, stripInterpolations } from "./expr";

/** Text placeholders: only {{name}} or {{name|fallback}} with a known name; no other braces. */
export const TEXT_VARS = ["title"] as const;
const textCheck = (s: string, ctx: z.RefinementCtx) => {
  const rest = s.replace(/\{\{\s*([a-zA-Z]+)\s*(\|[^{}|]*)?\}\}/g, (_, name: string) => ((TEXT_VARS as readonly string[]).includes(name) ? "" : "\u0000"));
  if (rest.includes("\u0000")) ctx.addIssue({ code: "custom", message: `unknown text placeholder (allowed: ${TEXT_VARS.map((v) => `{{${v}}}`).join(", ")})` });
  else if (/[{}]/.test(rest)) ctx.addIssue({ code: "custom", message: "braces are only allowed as {{placeholder}}" });
};
const exprCheck = (s: string, ctx: z.RefinementCtx) => {
  const e = checkExpr(s);
  if (e) ctx.addIssue({ code: "custom", message: `invalid expression: ${e}` });
};
const interpCheck = (charset: RegExp, what: string) => (s: string, ctx: z.RefinementCtx) => {
  const e = checkInterpolated(s);
  if (e) { ctx.addIssue({ code: "custom", message: `invalid expression in ${what}: ${e}` }); return; }
  if (!charset.test(stripInterpolations(s))) ctx.addIssue({ code: "custom", message: `${what} contains characters that are not allowed` });
};

/* ------------------------------------------------------------------ */
/* Scalars                                                             */
/* ------------------------------------------------------------------ */

/** A number, or an expression string evaluated against the current variables (see expr.ts). */
export const Num = z.union([
  z.number().min(-L.absValue).max(L.absValue),
  z.string().min(1).max(L.expression).superRefine(exprCheck),
]);
export type Num = z.infer<typeof Num>;

const NumPoint = z.tuple([Num, Num]);
const Coord = z.number().min(-L.coordinate).max(L.coordinate);
const Point = z.tuple([Coord, Coord]);
const Range = z.tuple([z.number().min(-L.absValue).max(L.absValue), z.number().min(-L.absValue).max(L.absValue)]);
const Box = z.tuple([Coord, Coord, Coord, Coord]);
/** A [min, max] pair with both ends inside [lo, hi]. */
const RangeIn = (lo: number, hi: number) => z.tuple([z.number().min(lo).max(hi), z.number().min(lo).max(hi)]);
const NumBox = z.tuple([Num, Num, Num, Num]);

const Hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "expected #rgb, #rrggbb or #rrggbbaa");

/** Paint: "#hex" | "rgba(...)" | "$n" (palette index) | "gradient:id" | "none". `{expr}` interpolation allowed. */
export const PAINT_FORM = /^(#[0-9a-fA-F]{3,8}|(rgba?|hsla?)\([\d\s.,%+-]+\)|\$-?\d+(\.\d+)?|gradient:[a-zA-Z][\w-]{0,47}|none|transparent)$/;
export const Paint = z.string().min(1).max(L.paint).superRefine(interpCheck(PAINT_FORM, "paint"));
const PATH_CHARS = /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]*$/;
const POINTS_CHARS = /^[0-9eE\s,.+-]*$/;

const Id = z.string().regex(/^[a-zA-Z][\w-]{0,47}$/, "ids start with a letter; letters, digits, _ and - only");
const Tag = z.string().regex(/^[a-zA-Z][\w-]{0,31}$/);

export const EaseName = z.enum(["smooth", "snappy", "spring", "soft", "linear", "bounce"]);
export type EaseName = z.infer<typeof EaseName>;

export const Driver = z.enum(["progress", "timeUsed", "pace"]);
export type Driver = z.infer<typeof Driver>;

/* ------------------------------------------------------------------ */
/* Conditions & transitions                                            */
/* ------------------------------------------------------------------ */

export const SlotState = z.enum(["done", "started", "undone", "filler", "real"]);
export type SlotState = z.infer<typeof SlotState>;

export const ConditionObject = z
  .object({
    progress: Range.optional(),
    timeUsed: Range.optional(),
    pace: Range.optional(),
    slot: SlotState.optional(),
    finale: z.boolean().optional(),
  })
  .strict();

export const ConditionName = z.enum(["always", "done", "started", "undone", "filler", "real", "finale", "notFinale"]);

/** When a node is visible. All keys of the object form must hold (AND). Ranges are inclusive. */
export const Condition = z.union([ConditionName, ConditionObject]);
export type Condition = z.infer<typeof Condition>;

/** How a node appears when its condition becomes true. Exit is always the reverse (never a snap). */
export const Enter = z
  .object({
    /** draw: stretches along local +x from `origin` (scaleX 0 → 1), e.g. a line drawing itself. */
    type: z.enum(["fade", "pop", "grow", "rise", "draw", "none"]).default("fade"),
    duration: z.number().min(0).max(L.enterDuration).optional(),
    delay: Num.optional(),
    ease: EaseName.optional(),
    /** pop/grow: starting scale. rise: starting y offset (scene units). */
    from: z.number().optional(),
  })
  .strict();
export type Enter = z.infer<typeof Enter>;

/* ------------------------------------------------------------------ */
/* SVG nodes                                                           */
/* ------------------------------------------------------------------ */

export const StaticTransform = z
  .object({
    x: Num.optional(),
    y: Num.optional(),
    rotate: Num.optional(),
    scale: Num.optional(),
    scaleX: Num.optional(),
    scaleY: Num.optional(),
  })
  .strict();
export type StaticTransform = z.infer<typeof StaticTransform>;

export const Repeat = z.object({ count: z.number().int().min(1).max(L.repeatCount), seed: z.number().optional() }).strict();

const nodeCommon = {
  tag: z.union([Tag, z.array(Tag).max(6)]).optional(),
  if: z.string().min(1).max(L.expression).superRefine(exprCheck).optional(),
  repeat: Repeat.optional(),
  fill: Paint.optional(),
  stroke: Paint.optional(),
  strokeWidth: Num.optional(),
  strokeLinecap: z.enum(["butt", "round", "square"]).optional(),
  strokeLinejoin: z.enum(["miter", "round", "bevel"]).optional(),
  strokeDasharray: z.string().max(60).regex(/^[0-9\s,.]*$/, "numbers, spaces and commas only").optional(),
  opacity: Num.optional(),
  filter: Id.optional(),
  blend: z.enum(["normal", "screen", "multiply", "overlay", "soft-light", "lighten"]).optional(),
  transform: StaticTransform.optional(),
  origin: NumPoint.optional(),
  visibleWhen: Condition.optional(),
  enter: Enter.optional(),
};

type NodeCommon = {
  tag?: string | string[];
  if?: string;
  repeat?: z.infer<typeof Repeat>;
  fill?: string;
  stroke?: string;
  strokeWidth?: Num;
  strokeLinecap?: "butt" | "round" | "square";
  strokeLinejoin?: "miter" | "round" | "bevel";
  strokeDasharray?: string;
  opacity?: Num;
  filter?: string;
  blend?: "normal" | "screen" | "multiply" | "overlay" | "soft-light" | "lighten";
  transform?: StaticTransform;
  origin?: [Num, Num];
  visibleWhen?: Condition;
  enter?: Enter;
};

export type SvgNode =
  | (NodeCommon & { type: "path"; d: string })
  | (NodeCommon & { type: "rect"; x?: Num; y?: Num; w: Num; h: Num; rx?: Num })
  | (NodeCommon & { type: "circle"; cx?: Num; cy?: Num; r: Num })
  | (NodeCommon & { type: "ellipse"; cx?: Num; cy?: Num; rx: Num; ry: Num })
  | (NodeCommon & { type: "polygon"; points: string })
  | (NodeCommon & { type: "line"; x1: Num; y1: Num; x2: Num; y2: Num })
  | (NodeCommon & {
      type: "text";
      text: string;
      x?: Num;
      y?: Num;
      size?: Num;
      font?: "serif" | "sans" | "mono";
      weight?: number;
      italic?: boolean;
      letterSpacing?: number;
      anchor?: "start" | "middle" | "end";
    })
  | (NodeCommon & { type: "group"; children: SvgNode[] });

export const SvgNode: z.ZodType<SvgNode> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({ ...nodeCommon, type: z.literal("path"), d: z.string().min(1).max(L.pathData).superRefine(interpCheck(PATH_CHARS, "path data")) }).strict(),
    z.object({ ...nodeCommon, type: z.literal("rect"), x: Num.optional(), y: Num.optional(), w: Num, h: Num, rx: Num.optional() }).strict(),
    z.object({ ...nodeCommon, type: z.literal("circle"), cx: Num.optional(), cy: Num.optional(), r: Num }).strict(),
    z.object({ ...nodeCommon, type: z.literal("ellipse"), cx: Num.optional(), cy: Num.optional(), rx: Num, ry: Num }).strict(),
    z.object({ ...nodeCommon, type: z.literal("polygon"), points: z.string().min(1).max(L.polygonPoints).superRefine(interpCheck(POINTS_CHARS, "points")) }).strict(),
    z.object({ ...nodeCommon, type: z.literal("line"), x1: Num, y1: Num, x2: Num, y2: Num }).strict(),
    z
      .object({
        ...nodeCommon,
        type: z.literal("text"),
        /** Plain text. `{{title}}` or `{{title|Fallback}}` inserts the task title passed to <ProgressScene title>. */
        text: z.string().min(1).max(L.textLength).superRefine(textCheck),
        x: Num.optional(),
        y: Num.optional(),
        size: Num.optional(),
        font: z.enum(["serif", "sans", "mono"]).optional(),
        weight: z.number().int().min(100).max(900).optional(),
        italic: z.boolean().optional(),
        /** Extra space between letters, in scene units. */
        letterSpacing: z.number().min(-5).max(40).optional(),
        anchor: z.enum(["start", "middle", "end"]).optional(),
      })
      .strict(),
    z.object({ ...nodeCommon, type: z.literal("group"), children: z.array(SvgNode).max(L.groupChildren) }).strict(),
  ]),
) as z.ZodType<SvgNode>;

/* ------------------------------------------------------------------ */
/* Defs                                                                */
/* ------------------------------------------------------------------ */

const Stop = z.object({ offset: z.number().min(0).max(1), color: Paint, opacity: z.number().min(0).max(1).optional() }).strict();

export const GradientDef = z.discriminatedUnion("type", [
  z
    .object({
      id: Id,
      type: z.literal("linear"),
      x1: z.number().default(0),
      y1: z.number().default(0),
      x2: z.number().default(0),
      y2: z.number().default(1),
      units: z.enum(["bbox", "user"]).default("bbox"),
      stops: z.array(Stop).min(1).max(L.gradientStops),
    })
    .strict(),
  z
    .object({
      id: Id,
      type: z.literal("radial"),
      cx: z.number().default(0.5),
      cy: z.number().default(0.5),
      r: z.number().default(0.5),
      fx: z.number().optional(),
      fy: z.number().optional(),
      units: z.enum(["bbox", "user"]).default("bbox"),
      stops: z.array(Stop).min(1).max(L.gradientStops),
    })
    .strict(),
]);
export type GradientDef = z.infer<typeof GradientDef>;

export const FilterDef = z
  .object({
    id: Id,
    type: z.enum(["blur", "glow"]),
    stdDeviation: z.number().min(0).max(30).default(4),
    color: Paint.optional(),
    strength: z.number().min(0).max(3).default(1),
  })
  .strict();
export type FilterDef = z.infer<typeof FilterDef>;

export const Defs = z
  .object({
    gradients: z.array(GradientDef).max(L.gradients).default([]),
    filters: z.array(FilterDef).max(L.filters).default([]),
  })
  .strict();
export type Defs = z.infer<typeof Defs>;

/* ------------------------------------------------------------------ */
/* Layout rules (perStepElement)                                       */
/* ------------------------------------------------------------------ */

export const LayoutRule = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("tree"),
      /** Trunk centre line, bottom to top. Branch anchors are sampled along it. */
      spine: z.array(Point).min(2).max(L.polylinePoints),
      /** Portion of the spine (0 bottom – 1 top) where branches attach. */
      tRange: Range.default([0.18, 0.92]),
      /** Branch elevation above horizontal in degrees, at bottom → top. */
      elevation: Range.default([8, 40]),
      /** Branch length in scene units at bottom → top. Templates are drawn at unit length 100. */
      length: Range.default([70, 40]),
      lengthJitter: z.number().min(0).max(0.8).default(0.12),
      angleJitter: z.number().min(0).max(45).default(6),
      /** Trunk width at bottom → top; anchors sit on the trunk edge. */
      trunkWidth: Range.default([10, 4]),
      startSide: z.enum(["left", "right"]).default("left"),
    })
    .strict(),
  z
    .object({
      type: z.literal("grid"),
      /** [x, y, w, h]. Boxes are bottom-aligned inside the area. */
      area: Box,
      /** "auto" = one row with one column per slot (a skyline, a shelf); a number = fixed columns. */
      columns: z.union([z.literal("auto"), z.number().int().min(1).max(24)]).default("auto"),
      gap: z.number().min(0).default(4),
      rowGap: z.number().min(0).optional(),
      /** One-row mode: random width variation (0 = equal widths). */
      widthJitter: z.number().min(0).max(0.9).default(0),
      /** One-row mode: box height range in scene units. Defaults to the full area height. */
      height: Range.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("scatter"),
      area: Box,
      shape: z.enum(["rect", "ellipse"]).default("rect"),
      minDistance: z.number().min(0).optional(),
      /** index: point i depends on slot index. step: each point is seeded by its step id, so a step keeps its place when other steps are added, removed or reordered. */
      keyBy: z.enum(["index", "step"]).default("index"),
      scale: Range.default([1, 1]),
      rotate: Range.default([0, 0]),
    })
    .strict(),
  z
    .object({
      type: z.literal("path"),
      points: z.array(Point).min(2).max(L.polylinePoints),
      smooth: z.boolean().default(true),
      orient: z.boolean().default(false),
      /** even: (i+.5)/n · ends: first/last on the endpoints · cumulative: where cumulative step weight lands, (Σw up to slot)/Σw — matches a fill's level. */
      spacing: z.enum(["even", "ends", "cumulative"]).default("even"),
    })
    .strict(),
]);
export type LayoutRule = z.infer<typeof LayoutRule>;

/* ------------------------------------------------------------------ */
/* Cells: sub-elements of a per-step element, split among its steps    */
/* ------------------------------------------------------------------ */

export const CellArrange = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("grid"),
      /** [x, y, w, h] in element-local units (expressions allowed). */
      area: NumBox,
      cellW: z.number().min(0.5).max(L.coordinate),
      cellH: z.number().min(0.5).max(L.coordinate),
      gapX: z.number().min(0).default(2),
      gapY: z.number().min(0).default(2),
    })
    .strict(),
  z
    .object({
      type: z.literal("scatter"),
      center: NumPoint,
      radius: NumPoint,
      count: z.number().int().min(1).max(L.cellArrangeCount),
      minDistance: z.number().min(0).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("along"),
      from: NumPoint,
      to: NumPoint,
      count: z.number().int().min(1).max(L.cellArrangeCount),
      jitter: z.number().min(0).default(0),
    })
    .strict(),
]);

export const CellSpec = z
  .object({
    arrange: CellArrange,
    /** Static transform applied to all cells (e.g. keep a foliage pad level: { rotate: "-rot" }). */
    transform: StaticTransform.optional(),
    /** Drawn for every cell, always (an unlit window). */
    off: z.array(SvgNode).max(L.cellNodes).default([]),
    /** Drawn when the cell's step is done (a lit window, a leaf). */
    on: z.array(SvgNode).min(1).max(L.cellNodes),
    /** Fraction of cells that can ever turn on (the rest stay off). */
    onRatio: z.number().min(0).max(1).default(1),
    /** On filler slots (no step): fraction of cells shown on, permanently. */
    fillerOnRatio: z.number().min(0).max(1).default(0),
    order: z.enum(["index", "random", "bottomUp", "topDown", "centerOut"]).default("index"),
    stagger: z.number().min(0).max(0.5).default(0.03),
    /** Cap on the whole cascade, seconds. */
    maxDuration: z.number().min(0).max(L.cascadeDuration).default(0.8),
    delay: z.number().min(0).max(L.cascadeDuration).default(0),
    enter: Enter.default({ type: "pop" }),
  })
  .strict();
export type CellSpec = z.infer<typeof CellSpec>;

/* ------------------------------------------------------------------ */
/* Effects                                                             */
/* ------------------------------------------------------------------ */

const effectBase = { delay: z.number().min(0).max(L.effectDelay).default(0) };
/** "element", "scene", or a node tag. Restricted to tag characters (it is used in DOM selectors). */
const EffectTarget = Tag;
const Dur = (def: number) => z.number().min(0.05).max(L.effectDuration).default(def);

export const Effect = z.discriminatedUnion("type", [
  z
    .object({
      ...effectBase,
      type: z.literal("particles"),
      emitter: Id,
      /** fill: random point in `area` that is below the current surface of the emitter's `confine.fill`. */
      at: z.enum(["element", "center", "point", "area", "fill"]).default("element"),
      point: Point.optional(),
      area: Box.optional(),
      count: z.number().int().min(1).max(L.particlesPerBurst).optional(),
      repeat: z.number().int().min(1).max(L.effectRepeat).default(1),
      interval: z.number().min(0).max(3).default(0.25),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("pulse"),
      target: EffectTarget.default("element"),
      scale: z.number().min(0.5).max(2).default(1.06),
      duration: Dur(0.45),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("bounce"),
      target: EffectTarget.default("element"),
      amount: z.number().min(0).max(0.6).default(0.12),
      duration: Dur(0.55),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("glow"),
      target: EffectTarget.default("element"),
      /** Nodes with this tag inside the target are flashed. Keep them at opacity 0 in the template. */
      tag: Tag.default("glow"),
      peak: z.number().min(0).max(1).default(1),
      duration: Dur(0.9),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("ripple"),
      target: EffectTarget.default("element"),
      /** Nodes with this tag inside the target expand and fade (a ring pulsing outward). They start invisible. */
      tag: Tag.default("ripple"),
      scale: z.number().min(1).max(10).default(2.6),
      peak: z.number().min(0).max(1).default(0.8),
      duration: Dur(1.2),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("flash"),
      color: Paint.default("#ffffff"),
      peak: z.number().min(0).max(1).default(0.2),
      duration: Dur(0.6),
    })
    .strict(),
]);
export type Effect = z.infer<typeof Effect>;

/* ------------------------------------------------------------------ */
/* Particles                                                           */
/* ------------------------------------------------------------------ */

export const Emitter = z
  .object({
    shape: z.enum(["circle", "square", "petal", "leaf", "spark", "streak", "ring", "star"]).default("circle"),
    colors: z.array(Paint).min(1).max(12),
    count: z.union([z.number().int().min(1).max(L.particlesPerBurst), RangeIn(1, L.particlesPerBurst)]).default(12),
    /** Direction in degrees; -90 is up. */
    angle: z.number().default(-90),
    spread: z.number().min(0).max(360).default(360),
    speed: RangeIn(0, 2000).default([40, 120]),
    gravity: z.number().min(-2000).max(2000).default(60),
    /** Fraction of velocity kept per second (1 = no drag). */
    drag: z.number().min(0).max(1).default(0.6),
    life: RangeIn(0.05, L.particleLife).default([0.8, 1.4]),
    size: RangeIn(0, 100).default([2, 4]),
    sizeEnd: z.number().min(0).max(4).default(1),
    spin: RangeIn(-3600, 3600).default([0, 0]),
    wobble: z.number().min(0).max(80).default(0),
    wobbleSpeed: z.number().min(0).max(20).default(2),
    jitter: z.number().min(0).max(200).default(0),
    opacity: z.number().min(0).max(1).default(1),
    blend: z.enum(["normal", "add"]).default("normal"),
    /** streak: trail length factor (seconds of velocity). */
    trail: z.number().min(0).max(1).default(0.06),
    /** perBurst: every particle of one burst shares a colour (fireworks). */
    colorMode: z.enum(["perParticle", "perBurst"]).default("perParticle"),
    /** Keep particles inside a fill: they spawn below its surface and die when they rise above it (bubbles). Fill must have direction "up". */
    confine: z.object({ fill: Id, margin: z.number().min(0).max(50).default(1) }).strict().optional(),
    /** Emitter id fired at each particle's death position (fireworks). */
    onDeath: Id.optional(),
  })
  .strict();
export type Emitter = z.infer<typeof Emitter>;

/* ------------------------------------------------------------------ */
/* Layers                                                              */
/* ------------------------------------------------------------------ */

const layerBase = {
  id: Id,
  /** Tag on the whole layer group, so effects and idle layers can target a layer (e.g. pulse two layers together). */
  tag: Tag.optional(),
  /** Pivot for layer-level pulse/idle/bindings, in scene units. Give layers you pulse together the same origin. */
  origin: z.tuple([Coord, Coord]).optional(),
  opacity: z.number().min(0).max(1).optional(),
  visibleWhen: Condition.optional(),
  enter: Enter.optional(),
};

export const ShapeLayer = z.object({ ...layerBase, kind: z.literal("shape"), nodes: z.array(SvgNode).max(L.nodesPerLayer) }).strict();

export const PerStepElementLayer = z
  .object({
    ...layerBase,
    kind: z.literal("perStepElement"),
    layout: LayoutRule,
    /** Number of slots = clamp(stepCount, min, max). Extra slots are fillers; extra steps share slots. */
    count: z.object({ min: z.number().int().min(0).max(L.slots).default(0), max: z.number().int().min(1).max(L.slots).default(16) }).strict().default({ min: 0, max: 16 }),
    distribute: z.enum(["spread", "sequential"]).default("spread"),
    element: z
      .object({
        nodes: z.array(SvgNode).max(L.elementNodes).default([]),
        cells: CellSpec.optional(),
        /** Element-local point where element-targeted particles spawn. */
        emitPoint: NumPoint.default([0, 0]),
        /** Element-local pivot for pulse/bounce. */
        pivot: NumPoint.default([0, 0]),
        /** Invisible shapes that receive hover/tap/focus. */
        hitArea: z.array(SvgNode).max(L.hitAreaNodes).default([]),
      })
      .strict(),
  })
  .strict();

export const FillLayer = z
  .object({
    ...layerBase,
    kind: z.literal("fill"),
    mode: z.enum(["liquid", "sweep", "glow"]).default("sweep"),
    /** [x, y, w, h] of the region that fills. */
    bounds: Box,
    /** Clip shape for the region. Defaults to the bounds rectangle. */
    clip: z.array(SvgNode).max(12).default([]),
    paint: Paint.default("$0"),
    direction: z.enum(["up", "down", "left", "right"]).default("up"),
    /** Maps progress 0–1 onto this fill-level range. */
    range: Range.default([0, 1]),
    wave: z.object({ amplitude: z.number().min(0).max(40).default(3), wavelength: z.number().min(4).max(400).default(40), period: z.number().min(0.3).max(20).default(3) }).strict().optional(),
    slosh: z
      .object({
        angle: z.number().min(0).max(20).default(4),
        duration: z.number().min(0.2).max(L.enterDuration).default(1.4),
        /** Also slosh on pointer movement over the scene, and lean with device tilt where the browser allows it. */
        interactive: z.boolean().default(false),
      })
      .strict()
      .optional(),
    /** Extra paints drawn with the same surface shape (they share level, wave and slosh), e.g. a shade that appears at 50%. */
    tints: z
      .array(
        z
          .object({
            paint: Paint.default("none"),
            opacity: z.number().min(0).max(1).default(1),
            /** A stroke on a liquid tint shows only along the surface (the rest is clipped): a meniscus line. */
            stroke: Paint.optional(),
            strokeWidth: z.number().min(0).max(20).optional(),
            visibleWhen: Condition.optional(),
            enter: Enter.optional(),
          })
          .strict(),
      )
      .max(6)
      .default([]),
    /** glow mode: nodes whose opacity follows progress across opacityRange. */
    nodes: z.array(SvgNode).max(40).default([]),
    opacityRange: Range.default([0, 1]),
    duration: z.number().min(0).max(3).default(0.7),
  })
  .strict();

export const PathFollowerLayer = z
  .object({
    ...layerBase,
    kind: z.literal("pathFollower"),
    points: z.array(Point).min(2).max(L.polylinePoints),
    smooth: z.boolean().default(true),
    driver: Driver.default("progress"),
    /** Driver value range mapped to path start → end. */
    range: Range.default([0, 1]),
    orient: z.boolean().default(false),
    /** The follower, drawn around (0,0). */
    nodes: z.array(SvgNode).min(1).max(40),
    showPath: z.object({ stroke: Paint, strokeWidth: z.number().default(1), opacity: z.number().default(0.4), dasharray: z.string().max(60).regex(/^[0-9\s,.]*$/).optional() }).strict().optional(),
    duration: z.number().min(0).max(L.enterDuration).default(0.8),
    /** Easing of the move along the path (default: ease-in-out). */
    ease: EaseName.optional(),
  })
  .strict();

export const ParticlesLayer = z
  .object({
    id: Id,
    kind: z.literal("particles"),
    emitter: Emitter,
    continuous: z
      .object({
        /** Particles per second, or a rate that follows a driver: { driver, range: [rateAt0, rateAt1] } (driver value clamped to 0–1). */
        rate: z.union([
          z.number().min(0.01).max(L.continuousRate),
          z.object({ driver: Driver.default("progress"), range: RangeIn(0, L.continuousRate) }).strict(),
        ]),
        when: Condition,
        area: Box,
      })
      .strict()
      .optional(),
  })
  .strict();

export const Binding = z
  .object({
    /** Tag of nodes inside this layer, or "*" for the whole layer. */
    target: z.union([z.literal("*"), Tag]).default("*"),
    prop: z.enum(["opacity", "x", "y", "rotate", "scale", "scaleX", "scaleY", "fill"]),
    driver: Driver.default("timeUsed"),
    /** [driverValue, propValue] pairs, sorted by driverValue; linear in between, clamped outside. */
    stops: z.array(z.tuple([z.number().min(-L.absValue).max(L.absValue), z.union([z.number().min(-L.absValue).max(L.absValue), Paint])])).min(1).max(L.bindingStops),
    duration: z.number().min(0).max(L.enterDuration).default(0.6),
  })
  .strict();
export type Binding = z.infer<typeof Binding>;

export const TimeReactiveLayer = z
  .object({ ...layerBase, kind: z.literal("timeReactive"), nodes: z.array(SvgNode).max(L.nodesPerLayer), bindings: z.array(Binding).min(1).max(L.bindings) })
  .strict();

export const IdleLayer = z
  .object({
    id: Id,
    kind: z.literal("idle"),
    /** Animate every node in the scene carrying this tag... */
    target: Tag.optional(),
    /** ...or animate this layer's own top-level nodes. */
    nodes: z.array(SvgNode).max(L.nodesPerLayer).default([]),
    motion: z.enum(["sway", "float", "twinkle", "flicker", "drift", "pulse", "travel", "jitter"]),
    /** Run only while this holds (e.g. { pace: [-1, -0.2] }); motion eases back to rest when it stops. */
    when: Condition.optional(),
    /** Degrees (sway), units (float/drift/travel), scale delta (pulse). */
    amplitude: z.number().min(-800).max(800).default(2),
    period: z.union([z.number().min(0.1).max(L.idlePeriod), RangeIn(0.1, L.idlePeriod)]).default([3, 5]),
    /** Fraction of targets animated (performance). */
    sample: z.number().min(0).max(1).default(1),
    /** Lowest opacity for twinkle/flicker. */
    min: z.number().min(0).max(1).default(0.4),
    origin: z.enum(["center", "bottom", "top", "left", "right"]).default("center"),
  })
  .strict();

export const LinksLayer = z
  .object({
    ...layerBase,
    kind: z.literal("links"),
    /** Id of the perStepElement layer whose elements are connected. */
    of: Id,
    /**
     * previousDone: each done element links to the nearest done element before it (in step order).
     * A link appears/disappears as steps are ticked; untick a middle step and its neighbours re-link.
     */
    rule: z.enum(["previousDone"]).default("previousDone"),
    /** Element-local point the link attaches to on both ends. */
    anchor: z.tuple([z.number(), z.number()]).default([0, 0]),
    /** Gap left at the start and end of each link, in scene units (so lines stop short of stars). */
    trim: z.tuple([z.number().min(0).max(200), z.number().min(0).max(200)]).default([0, 0]),
    /** One link, drawn from (0,0) along +x to (len,0). Variables: len, angle. */
    nodes: z.array(SvgNode).min(1).max(12),
    /** How each link appears; reverse on exit. */
    enter: Enter.default({ type: "draw" }),
  })
  .strict();

export const Layer = z.discriminatedUnion("kind", [
  ShapeLayer,
  PerStepElementLayer,
  FillLayer,
  PathFollowerLayer,
  ParticlesLayer,
  TimeReactiveLayer,
  IdleLayer,
  LinksLayer,
]);
export type LinksLayer = z.infer<typeof LinksLayer>;
export type Layer = z.infer<typeof Layer>;
export type ShapeLayer = z.infer<typeof ShapeLayer>;
export type PerStepElementLayer = z.infer<typeof PerStepElementLayer>;
export type FillLayer = z.infer<typeof FillLayer>;
export type PathFollowerLayer = z.infer<typeof PathFollowerLayer>;
export type ParticlesLayer = z.infer<typeof ParticlesLayer>;
export type TimeReactiveLayer = z.infer<typeof TimeReactiveLayer>;
export type IdleLayer = z.infer<typeof IdleLayer>;

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

export const Meta = z
  .object({
    name: z.string().min(1).max(L.themeName),
    description: z.string().max(L.description).default(""),
    palette: z.array(Hex).min(1).max(L.palette),
    background: Paint.default("#0b0c0e"),
    viewBox: z.tuple([z.number().min(50).max(2000), z.number().min(50).max(2000)]).default([480, 320]),
    seed: z.number().int().default(1),
    renderer: z.enum(["svg", "pixel-battle", "pixel-zoro", "pixel-monarch", "pixel-lofi"]).optional(),
  })
  .strict();
export type Meta = z.infer<typeof Meta>;

export const Milestone = z.object({ at: z.number().gt(0).lt(1), effects: z.array(Effect).max(L.effectsPerList) }).strict();

export const Finale = z.object({ duration: z.number().min(0.5).max(L.finaleDuration).default(2.5), effects: z.array(Effect).max(L.finaleEffects).default([]) }).strict();

export const ThemeConfig = z
  .object({
    version: z.literal(1).default(1),
    meta: Meta,
    defs: Defs.default({ gradients: [], filters: [] }),
    layers: z.array(Layer).max(L.layers),
    onStepComplete: z.array(Effect).max(L.effectsPerList).default([]),
    onStepUndo: z.array(Effect).max(L.effectsPerList).default([]),
    milestones: z.array(Milestone).max(L.milestones).default([]),
    finale: Finale.default({ duration: 2.5, effects: [] }),
  })
  .strict();
export type ThemeConfig = z.infer<typeof ThemeConfig>;
/** What authors write (defaults not yet applied). */
export type ThemeConfigInput = z.input<typeof ThemeConfig>;

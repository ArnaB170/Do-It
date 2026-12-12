/**
 * ThemeConfig schema.
 *
 * A theme is pure data. Everything a scene can do is expressed through the
 * primitives below and rendered by the shared engine. If a theme needs a new
 * capability, extend this schema and the engine; never special-case a theme.
 */
import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Scalars                                                             */
/* ------------------------------------------------------------------ */

/** A number, or an expression string evaluated against the current variables (see expr.ts). */
export const Num = z.union([z.number(), z.string().min(1).max(240)]);
export type Num = z.infer<typeof Num>;

const NumPoint = z.tuple([Num, Num]);
const Point = z.tuple([z.number(), z.number()]);
const Range = z.tuple([z.number(), z.number()]);
const Box = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const NumBox = z.tuple([Num, Num, Num, Num]);

const Hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "expected #rgb, #rrggbb or #rrggbbaa");

/** Paint: "#hex" | "rgba(...)" | "$n" (palette index) | "gradient:id" | "none". `{expr}` interpolation allowed. */
export const Paint = z.string().min(1).max(160);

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
    type: z.enum(["fade", "pop", "grow", "rise", "none"]).default("fade"),
    duration: z.number().min(0).max(4).optional(),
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

export const Repeat = z.object({ count: z.number().int().min(1).max(400), seed: z.number().optional() }).strict();

const nodeCommon = {
  tag: z.union([Tag, z.array(Tag).max(6)]).optional(),
  if: z.string().max(240).optional(),
  repeat: Repeat.optional(),
  fill: Paint.optional(),
  stroke: Paint.optional(),
  strokeWidth: Num.optional(),
  strokeLinecap: z.enum(["butt", "round", "square"]).optional(),
  strokeLinejoin: z.enum(["miter", "round", "bevel"]).optional(),
  strokeDasharray: z.string().max(60).optional(),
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
  | (NodeCommon & { type: "group"; children: SvgNode[] });

export const SvgNode: z.ZodType<SvgNode> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({ ...nodeCommon, type: z.literal("path"), d: z.string().min(1).max(8000) }).strict(),
    z.object({ ...nodeCommon, type: z.literal("rect"), x: Num.optional(), y: Num.optional(), w: Num, h: Num, rx: Num.optional() }).strict(),
    z.object({ ...nodeCommon, type: z.literal("circle"), cx: Num.optional(), cy: Num.optional(), r: Num }).strict(),
    z.object({ ...nodeCommon, type: z.literal("ellipse"), cx: Num.optional(), cy: Num.optional(), rx: Num, ry: Num }).strict(),
    z.object({ ...nodeCommon, type: z.literal("polygon"), points: z.string().min(1).max(4000) }).strict(),
    z.object({ ...nodeCommon, type: z.literal("line"), x1: Num, y1: Num, x2: Num, y2: Num }).strict(),
    z.object({ ...nodeCommon, type: z.literal("group"), children: z.array(SvgNode).max(200) }).strict(),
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
      stops: z.array(Stop).min(1).max(12),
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
      stops: z.array(Stop).min(1).max(12),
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
    gradients: z.array(GradientDef).max(40).default([]),
    filters: z.array(FilterDef).max(10).default([]),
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
      spine: z.array(Point).min(2).max(40),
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
      scale: Range.default([1, 1]),
      rotate: Range.default([0, 0]),
    })
    .strict(),
  z
    .object({
      type: z.literal("path"),
      points: z.array(Point).min(2).max(60),
      smooth: z.boolean().default(true),
      orient: z.boolean().default(false),
      spacing: z.enum(["even", "ends"]).default("even"),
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
      cellW: z.number().positive(),
      cellH: z.number().positive(),
      gapX: z.number().min(0).default(2),
      gapY: z.number().min(0).default(2),
    })
    .strict(),
  z
    .object({
      type: z.literal("scatter"),
      center: NumPoint,
      radius: NumPoint,
      count: z.number().int().min(1).max(120),
      minDistance: z.number().min(0).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("along"),
      from: NumPoint,
      to: NumPoint,
      count: z.number().int().min(1).max(120),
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
    off: z.array(SvgNode).max(20).default([]),
    /** Drawn when the cell's step is done (a lit window, a leaf). */
    on: z.array(SvgNode).min(1).max(20),
    /** Fraction of cells that can ever turn on (the rest stay off). */
    onRatio: z.number().min(0).max(1).default(1),
    /** On filler slots (no step): fraction of cells shown on, permanently. */
    fillerOnRatio: z.number().min(0).max(1).default(0),
    order: z.enum(["index", "random", "bottomUp", "topDown", "centerOut"]).default("index"),
    stagger: z.number().min(0).max(0.5).default(0.03),
    /** Cap on the whole cascade, seconds. */
    maxDuration: z.number().min(0).max(3).default(0.8),
    delay: z.number().min(0).max(3).default(0),
    enter: Enter.default({ type: "pop" }),
  })
  .strict();
export type CellSpec = z.infer<typeof CellSpec>;

/* ------------------------------------------------------------------ */
/* Effects                                                             */
/* ------------------------------------------------------------------ */

const effectBase = { delay: z.number().min(0).max(6).default(0) };

export const Effect = z.discriminatedUnion("type", [
  z
    .object({
      ...effectBase,
      type: z.literal("particles"),
      emitter: Id,
      at: z.enum(["element", "center", "point", "area"]).default("element"),
      point: Point.optional(),
      area: Box.optional(),
      count: z.number().int().min(1).max(300).optional(),
      repeat: z.number().int().min(1).max(30).default(1),
      interval: z.number().min(0).max(3).default(0.25),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("pulse"),
      target: z.string().default("element"),
      scale: z.number().min(0.5).max(2).default(1.06),
      duration: z.number().min(0.05).max(3).default(0.45),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("bounce"),
      target: z.string().default("element"),
      amount: z.number().min(0).max(0.6).default(0.12),
      duration: z.number().min(0.05).max(3).default(0.55),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("glow"),
      target: z.string().default("element"),
      /** Nodes with this tag inside the target are flashed. Keep them at opacity 0 in the template. */
      tag: Tag.default("glow"),
      peak: z.number().min(0).max(1).default(1),
      duration: z.number().min(0.05).max(4).default(0.9),
    })
    .strict(),
  z
    .object({
      ...effectBase,
      type: z.literal("flash"),
      color: Paint.default("#ffffff"),
      peak: z.number().min(0).max(1).default(0.2),
      duration: z.number().min(0.05).max(3).default(0.6),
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
    count: z.union([z.number().int().min(1).max(300), Range]).default(12),
    /** Direction in degrees; -90 is up. */
    angle: z.number().default(-90),
    spread: z.number().min(0).max(360).default(360),
    speed: Range.default([40, 120]),
    gravity: z.number().default(60),
    /** Fraction of velocity kept per second (1 = no drag). */
    drag: z.number().min(0).max(1).default(0.6),
    life: Range.default([0.8, 1.4]),
    size: Range.default([2, 4]),
    sizeEnd: z.number().min(0).max(4).default(1),
    spin: Range.default([0, 0]),
    wobble: z.number().min(0).max(80).default(0),
    wobbleSpeed: z.number().min(0).max(20).default(2),
    jitter: z.number().min(0).max(200).default(0),
    opacity: z.number().min(0).max(1).default(1),
    blend: z.enum(["normal", "add"]).default("normal"),
    /** streak: trail length factor (seconds of velocity). */
    trail: z.number().min(0).max(1).default(0.06),
    /** perBurst: every particle of one burst shares a colour (fireworks). */
    colorMode: z.enum(["perParticle", "perBurst"]).default("perParticle"),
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
  opacity: z.number().min(0).max(1).optional(),
  visibleWhen: Condition.optional(),
  enter: Enter.optional(),
};

export const ShapeLayer = z.object({ ...layerBase, kind: z.literal("shape"), nodes: z.array(SvgNode).max(200) }).strict();

export const PerStepElementLayer = z
  .object({
    ...layerBase,
    kind: z.literal("perStepElement"),
    layout: LayoutRule,
    /** Number of slots = clamp(stepCount, min, max). Extra slots are fillers; extra steps share slots. */
    count: z.object({ min: z.number().int().min(0).max(24).default(0), max: z.number().int().min(1).max(24).default(16) }).strict().default({ min: 0, max: 16 }),
    distribute: z.enum(["spread", "sequential"]).default("spread"),
    element: z
      .object({
        nodes: z.array(SvgNode).max(60).default([]),
        cells: CellSpec.optional(),
        /** Element-local point where element-targeted particles spawn. */
        emitPoint: NumPoint.default([0, 0]),
        /** Element-local pivot for pulse/bounce. */
        pivot: NumPoint.default([0, 0]),
        /** Invisible shapes that receive hover/tap/focus. */
        hitArea: z.array(SvgNode).max(6).default([]),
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
    slosh: z.object({ angle: z.number().min(0).max(20).default(4), duration: z.number().min(0.2).max(4).default(1.4) }).strict().optional(),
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
    points: z.array(Point).min(2).max(60),
    smooth: z.boolean().default(true),
    driver: Driver.default("progress"),
    /** Driver value range mapped to path start → end. */
    range: Range.default([0, 1]),
    orient: z.boolean().default(false),
    /** The follower, drawn around (0,0). */
    nodes: z.array(SvgNode).min(1).max(40),
    showPath: z.object({ stroke: Paint, strokeWidth: z.number().default(1), opacity: z.number().default(0.4), dasharray: z.string().optional() }).strict().optional(),
    duration: z.number().min(0).max(4).default(0.8),
  })
  .strict();

export const ParticlesLayer = z
  .object({
    id: Id,
    kind: z.literal("particles"),
    emitter: Emitter,
    continuous: z.object({ rate: z.number().min(0.1).max(120), when: Condition, area: Box }).strict().optional(),
  })
  .strict();

export const Binding = z
  .object({
    /** Tag of nodes inside this layer, or "*" for the whole layer. */
    target: z.string().default("*"),
    prop: z.enum(["opacity", "x", "y", "rotate", "scale", "fill"]),
    driver: Driver.default("timeUsed"),
    /** [driverValue, propValue] pairs, sorted by driverValue; linear in between, clamped outside. */
    stops: z.array(z.tuple([z.number(), z.union([z.number(), z.string()])])).min(1).max(12),
    duration: z.number().min(0).max(4).default(0.6),
  })
  .strict();
export type Binding = z.infer<typeof Binding>;

export const TimeReactiveLayer = z
  .object({ ...layerBase, kind: z.literal("timeReactive"), nodes: z.array(SvgNode).max(120), bindings: z.array(Binding).min(1).max(20) })
  .strict();

export const IdleLayer = z
  .object({
    id: Id,
    kind: z.literal("idle"),
    /** Animate every node in the scene carrying this tag... */
    target: Tag.optional(),
    /** ...or animate this layer's own top-level nodes. */
    nodes: z.array(SvgNode).max(120).default([]),
    motion: z.enum(["sway", "float", "twinkle", "flicker", "drift", "pulse", "travel"]),
    /** Degrees (sway), units (float/drift/travel), scale delta (pulse). */
    amplitude: z.number().min(-800).max(800).default(2),
    period: z.union([z.number().positive(), Range]).default([3, 5]),
    /** Fraction of targets animated (performance). */
    sample: z.number().min(0).max(1).default(1),
    /** Lowest opacity for twinkle/flicker. */
    min: z.number().min(0).max(1).default(0.4),
    origin: z.enum(["center", "bottom", "top", "left", "right"]).default("center"),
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
]);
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
    name: z.string().min(1).max(60),
    description: z.string().max(400).default(""),
    palette: z.array(Hex).min(1).max(16),
    background: z.string().max(120).default("#0b0c0e"),
    viewBox: z.tuple([z.number().min(50).max(2000), z.number().min(50).max(2000)]).default([480, 320]),
    seed: z.number().int().default(1),
  })
  .strict();
export type Meta = z.infer<typeof Meta>;

export const Milestone = z.object({ at: z.number().gt(0).lt(1), effects: z.array(Effect).max(8) }).strict();

export const Finale = z.object({ duration: z.number().min(0.5).max(5).default(2.5), effects: z.array(Effect).max(16).default([]) }).strict();

export const ThemeConfig = z
  .object({
    version: z.literal(1).default(1),
    meta: Meta,
    defs: Defs.default({ gradients: [], filters: [] }),
    layers: z.array(Layer).max(40),
    onStepComplete: z.array(Effect).max(8).default([]),
    onStepUndo: z.array(Effect).max(8).default([]),
    milestones: z.array(Milestone).max(8).default([]),
    finale: Finale.default({ duration: 2.5, effects: [] }),
  })
  .strict();
export type ThemeConfig = z.infer<typeof ThemeConfig>;
/** What authors write (defaults not yet applied). */
export type ThemeConfigInput = z.input<typeof ThemeConfig>;

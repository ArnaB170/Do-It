/**
 * Hard resource limits. The Zod schema enforces them; validate.ts clamps oversized
 * numbers / lists to these values (with a warning) before parsing. README §8 lists them.
 */
export const LIMITS = {
  /* structure */
  layers: 40,
  nodesPerLayer: 200,
  groupChildren: 200,
  nodeDepth: 12,
  repeatCount: 400,
  /** Rendered SVG elements per scene (all layers, slots, cells and repeats together). */
  renderedNodes: 6000,
  /* per-step elements */
  slots: 24,
  elementNodes: 60,
  hitAreaNodes: 6,
  cellNodes: 20,
  cellsPerSlot: 200,
  cellArrangeCount: 120,
  /* particles */
  particlesPerBurst: 300,
  particlesOnScreen: 900,
  continuousRate: 60,
  particleLife: 10,
  effectRepeat: 30,
  /* time (seconds) */
  enterDuration: 4,
  effectDuration: 4,
  effectDelay: 6,
  finaleDuration: 5,
  idlePeriod: 60,
  cascadeDuration: 3,
  /* lists */
  effectsPerList: 8,
  finaleEffects: 16,
  milestones: 8,
  bindings: 20,
  bindingStops: 12,
  palette: 16,
  gradients: 40,
  gradientStops: 12,
  filters: 10,
  polylinePoints: 60,
  /* strings (characters) */
  pathData: 8000,
  polygonPoints: 4000,
  expression: 240,
  paint: 160,
  themeName: 60,
  description: 400,
  stepLabel: 200,
  textLength: 120,
  /* numbers */
  coordinate: 10_000,
  absValue: 100_000,
} as const;

/** Plain-text config fields that are truncated (not rejected) when too long. */
export const TRUNCATABLE_TEXT = new Set(["name", "description"]);

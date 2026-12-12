/**
 * Graceful validation. Never throws.
 *  - Valid config            → returned as-is (defaults applied).
 *  - Partially invalid       → invalid layers / effects / defs are dropped, the rest renders.
 *  - Unusable (bad meta etc) → FALLBACK_THEME.
 */
import { z } from "zod";
import { Defs, Effect, Finale, GradientDef, FilterDef, Layer, Meta, Milestone, ThemeConfig, type SvgNode } from "./schema";
import { FALLBACK_THEME } from "./fallback";
import { checkExpr } from "./expr";

export interface ValidationResult {
  config: ThemeConfig;
  issues: string[];
  usedFallback: boolean;
}

const fmt = (prefix: string, err: z.ZodError) =>
  err.issues.slice(0, 4).map((i) => `${prefix}${i.path.length ? "." + i.path.join(".") : ""}: ${i.message}`);

let fallbackCache: ThemeConfig | null = null;
export function fallbackTheme(): ThemeConfig {
  if (!fallbackCache) fallbackCache = ThemeConfig.parse(FALLBACK_THEME);
  return fallbackCache;
}

function normalize(input: Record<string, unknown>): Record<string, unknown> {
  const out = { ...input };
  // Accept the shorthand { at, effect } as well as { at, effects: [] }
  if (Array.isArray(out.milestones)) {
    out.milestones = out.milestones.map((m) => {
      if (m && typeof m === "object" && "effect" in m && !("effects" in m)) {
        const { effect, ...rest } = m as Record<string, unknown>;
        return { ...rest, effects: Array.isArray(effect) ? effect : [effect] };
      }
      return m;
    });
  }
  return out;
}

function salvageList<T>(raw: unknown, schema: z.ZodType<T>, label: string, issues: string[]): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) { issues.push(`${label}: expected an array, dropped`); return []; }
  const out: T[] = [];
  raw.forEach((item, i) => {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
    else issues.push(...fmt(`${label}[${i}] dropped`, r.error));
  });
  return out;
}

export function validateTheme(input: unknown): ValidationResult {
  const issues: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { config: fallbackTheme(), issues: ["config is not an object; using fallback theme"], usedFallback: true };
  }
  const raw = normalize(input as Record<string, unknown>);
  let config: ThemeConfig;

  const full = ThemeConfig.safeParse(raw);
  if (full.success) {
    config = full.data;
  } else {
    const meta = Meta.safeParse(raw.meta);
    if (!meta.success) {
      issues.push(...fmt("meta", meta.error), "meta is invalid; using fallback theme");
      if (!issues.length) issues.push(...fmt("config", full.error));
      return { config: fallbackTheme(), issues, usedFallback: true };
    }
    const defsParsed = Defs.safeParse(raw.defs ?? {});
    let defs: z.infer<typeof Defs>;
    if (defsParsed.success) defs = defsParsed.data;
    else {
      const d = (raw.defs ?? {}) as Record<string, unknown>;
      defs = { gradients: salvageList(d.gradients, GradientDef, "defs.gradients", issues), filters: salvageList(d.filters, FilterDef, "defs.filters", issues) };
    }
    const known = new Set(["version", "meta", "defs", "layers", "onStepComplete", "onStepUndo", "milestones", "finale"]);
    for (const k of Object.keys(raw)) if (!known.has(k)) issues.push(`config.${k}: unknown key ignored`);
    const finale = Finale.safeParse(raw.finale ?? {});
    config = {
      version: 1,
      meta: meta.data,
      defs,
      layers: salvageList(raw.layers, Layer, "layers", issues),
      onStepComplete: salvageList(raw.onStepComplete, Effect, "onStepComplete", issues),
      onStepUndo: salvageList(raw.onStepUndo, Effect, "onStepUndo", issues),
      milestones: salvageList(raw.milestones, Milestone, "milestones", issues),
      finale: finale.success
        ? finale.data
        : { duration: 2.5, effects: salvageList((raw.finale as Record<string, unknown> | undefined)?.effects, Effect, "finale.effects", issues) },
    };
  }

  return { config: crossCheck(config, issues), issues, usedFallback: false };
}

/** Reference checks the schema cannot express. Fixes what it can, reports the rest. */
function crossCheck(c: ThemeConfig, issues: string[]): ThemeConfig {
  const seen = new Set<string>();
  const layers = c.layers.filter((l) => {
    if (seen.has(l.id)) { issues.push(`layers: duplicate id "${l.id}" dropped`); return false; }
    seen.add(l.id);
    return true;
  });
  const emitters = new Set(layers.filter((l) => l.kind === "particles").map((l) => l.id));
  for (const l of layers) {
    if (l.kind === "particles" && l.emitter.onDeath && !emitters.has(l.emitter.onDeath)) {
      issues.push(`layers.${l.id}.emitter.onDeath: unknown emitter "${l.emitter.onDeath}" removed`);
      l.emitter.onDeath = undefined;
    }
  }
  const fx = (list: z.infer<typeof Effect>[], label: string) =>
    list.filter((e) => {
      if (e.type === "particles" && !emitters.has(e.emitter)) { issues.push(`${label}: unknown emitter "${e.emitter}" — effect dropped`); return false; }
      return true;
    });

  // Expression syntax report (does not drop anything; bad expressions evaluate to 0)
  const exprIssues = new Set<string>();
  const checkStr = (s: unknown, where: string, braces: boolean) => {
    if (typeof s !== "string") return;
    const parts = braces ? Array.from(s.matchAll(/\{([^{}]+)\}/g), (m) => m[1]) : /^-?\d+(\.\d+)?$/.test(s.trim()) ? [] : [s];
    for (const p of parts) {
      const err = checkExpr(p);
      if (err && exprIssues.size < 12) exprIssues.add(`${where}: expression "${p}" — ${err}`);
    }
  };
  const walk = (nodes: SvgNode[] | undefined, where: string) => {
    nodes?.forEach((n, i) => {
      const w = `${where}[${i}]`;
      for (const [k, v] of Object.entries(n)) {
        if (k === "d" || k === "points" || k === "fill" || k === "stroke") checkStr(v, `${w}.${k}`, true);
        else if (k === "if" || ["x", "y", "w", "h", "rx", "ry", "r", "cx", "cy", "x1", "y1", "x2", "y2", "strokeWidth", "opacity"].includes(k)) checkStr(v, `${w}.${k}`, false);
      }
      if (n.type === "group") walk(n.children, `${w}.children`);
    });
  };
  for (const l of layers) {
    if ("nodes" in l) walk(l.nodes as SvgNode[], `layers.${l.id}.nodes`);
    if (l.kind === "perStepElement") {
      walk(l.element.nodes, `layers.${l.id}.element.nodes`);
      walk(l.element.cells?.on, `layers.${l.id}.element.cells.on`);
      walk(l.element.cells?.off, `layers.${l.id}.element.cells.off`);
    }
  }
  issues.push(...exprIssues);

  return {
    ...c,
    layers,
    onStepComplete: fx(c.onStepComplete, "onStepComplete"),
    onStepUndo: fx(c.onStepUndo, "onStepUndo"),
    milestones: c.milestones.map((m, i) => ({ ...m, effects: fx(m.effects, `milestones[${i}]`) })),
    finale: { ...c.finale, effects: fx(c.finale.effects, "finale.effects") },
  };
}

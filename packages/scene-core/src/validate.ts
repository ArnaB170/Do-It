/**
 * Graceful validation. Never throws.
 *  - Valid config            → returned as-is (defaults applied).
 *  - Partially invalid       → invalid layers / effects / defs are dropped, the rest renders.
 *  - Unusable (bad meta etc) → FALLBACK_THEME.
 */
import { z } from "zod";
import { Defs, Effect, Finale, GradientDef, FilterDef, Layer, Meta, Milestone, ThemeConfig } from "./schema";
import { FALLBACK_THEME } from "./fallback";
import { LIMITS, TRUNCATABLE_TEXT } from "./limits";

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
  let raw: Record<string, unknown>;
  try {
    raw = clampOversized(pruneDepth(normalize(JSON.parse(JSON.stringify(input)) as Record<string, unknown>), issues), issues);
  } catch {
    return { config: fallbackTheme(), issues: ["config is not plain JSON; using fallback theme"], usedFallback: true };
  }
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
  const linkOk = (l: (typeof layers)[number]) => {
    if (l.kind !== "links") return true;
    const src = layers.find((x) => x.id === l.of);
    if (src && src.kind === "perStepElement") return true;
    issues.push(`layers.${l.id}.of: "${l.of}" is not a perStepElement layer — links layer dropped`);
    return false;
  };
  for (let i = layers.length - 1; i >= 0; i--) if (!linkOk(layers[i])) layers.splice(i, 1);
  for (const l of layers) {
    if (l.kind !== "particles" || !l.emitter.confine) continue;
    const f = layers.find((x) => x.id === l.emitter.confine!.fill);
    if (!f || f.kind !== "fill" || f.direction !== "up" || f.mode === "glow") {
      issues.push(`layers.${l.id}.emitter.confine: "${l.emitter.confine.fill}" is not an upward fill layer — confine removed`);
      l.emitter.confine = undefined;
    }
  }
  // onDeath chains must not loop (A → B → A would respawn forever)
  const byId = new Map(layers.filter((l) => l.kind === "particles").map((l) => [l.id, l]));
  for (const l of byId.values()) {
    if (l.kind !== "particles") continue;
    const seenChain = new Set([l.id]);
    let cur = l.emitter.onDeath;
    while (cur) {
      if (seenChain.has(cur)) {
        issues.push(`layers.${l.id}.emitter.onDeath: chain loops back to "${cur}" — onDeath removed`);
        l.emitter.onDeath = undefined;
        break;
      }
      seenChain.add(cur);
      const next = byId.get(cur);
      cur = next && next.kind === "particles" ? next.emitter.onDeath : undefined;
    }
  }
  const fx = (list: z.infer<typeof Effect>[], label: string) =>
    list.filter((e) => {
      if (e.type === "particles" && !emitters.has(e.emitter)) { issues.push(`${label}: unknown emitter "${e.emitter}" — effect dropped`); return false; }
      return true;
    });

  return {
    ...c,
    layers,
    onStepComplete: fx(c.onStepComplete, "onStepComplete"),
    onStepUndo: fx(c.onStepUndo, "onStepUndo"),
    milestones: c.milestones.map((m, i) => ({ ...m, effects: fx(m.effects, `milestones[${i}]`) })),
    finale: { ...c.finale, effects: fx(c.finale.effects, "finale.effects") },
  };
}

/* ------------------------------------------------------------------ */
/* Resource limits: clamp instead of reject                            */
/* ------------------------------------------------------------------ */

const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const pathStr = (path: PropertyKey[]) => path.map((p) => (typeof p === "number" ? `[${p}]` : `.${String(p)}`)).join("").replace(/^\./, "");

function getParent(root: unknown, path: PropertyKey[]): [Record<string | number, unknown>, string | number] | null {
  let cur = root as Record<string | number, unknown>;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (typeof k === "symbol" || UNSAFE_KEYS.has(String(k))) return null;
    const next = cur?.[k as string | number];
    if (!next || typeof next !== "object") return null;
    cur = next as Record<string | number, unknown>;
  }
  const last = path[path.length - 1];
  if (last === undefined || typeof last === "symbol" || UNSAFE_KEYS.has(String(last))) return null;
  return [cur, last as string | number];
}

/**
 * Oversized numbers are clamped to their maximum and oversized lists truncated, each with a
 * warning. Plain-text fields (name, description) are truncated. Code-like strings (expressions,
 * path data, paints) are NOT truncated — a cut-off path or expression would be malformed — so
 * they remain validation errors and their layer is dropped.
 */
function clampOversized(data: Record<string, unknown>, issues: string[]): Record<string, unknown> {
  for (let pass = 0; pass < 8; pass++) {
    const r = ThemeConfig.safeParse(data);
    if (r.success) break;
    let changed = false;
    for (const is of r.error.issues) {
      if (is.code !== "too_big" || is.inclusive === false) continue;
      const max = Number(is.maximum);
      const ref = getParent(data, is.path);
      if (!ref) continue;
      const [parent, key] = ref;
      const cur = parent[key];
      const where = pathStr(is.path);
      if ((is.origin === "number" || is.origin === "int") && typeof cur === "number") {
        parent[key] = max;
        issues.push(`${where}: ${cur} exceeds the limit, clamped to ${max}`);
        changed = true;
      } else if (is.origin === "array" && Array.isArray(cur)) {
        parent[key] = cur.slice(0, max);
        issues.push(`${where}: ${cur.length} items exceeds the limit, truncated to ${max}`);
        changed = true;
      } else if (is.origin === "string" && typeof cur === "string" && TRUNCATABLE_TEXT.has(String(key))) {
        parent[key] = cur.slice(0, max);
        issues.push(`${where}: text longer than ${max} characters, truncated`);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return data;
}

/** Groups nested deeper than LIMITS.nodeDepth lose their children (with a warning). */
function pruneDepth(data: Record<string, unknown>, issues: string[]): Record<string, unknown> {
  let reported = false;
  const walk = (v: unknown, depth: number) => {
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth)); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.type === "group" && Array.isArray(o.children)) {
      if (depth >= LIMITS.nodeDepth) {
        o.children = [];
        if (!reported) { issues.push(`nodes nested deeper than ${LIMITS.nodeDepth} levels were removed`); reported = true; }
        return;
      }
      walk(o.children, depth + 1);
      return;
    }
    for (const [k, x] of Object.entries(o)) if (!UNSAFE_KEYS.has(k)) walk(x, depth);
  };
  walk(data, 0);
  return data;
}

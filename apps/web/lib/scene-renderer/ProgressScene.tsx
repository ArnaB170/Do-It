"use client";
/**
 * <ProgressScene> — renders any ThemeConfig. Contains no theme-specific code.
 */
import { Component, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import {
  LIMITS,
  buildSlotLayers,
  computeLinks,
  derive,
  fallbackTheme,
  makeSampler,
  resolvePaint,
  slotStates as computeSlotStates,
  toPlainText,
  validateTheme,
  type Deadline,
  type Derived,
  type Layer,
  type SlotInfo,
  type SlotLayer,
  type Step,
  type ValidationResult,
} from "@do-it/scene-core";
import { renderDefs, renderNodes, enterAttr, staticTransform, newBudget, HIDDEN, fmtN, type RenderCtx } from "./render";
import { PixelBattleScene } from "./PixelBattleScene";
import { ZoroWorkoutScene } from "./ZoroWorkoutScene";
import { ShadowMonarchScene } from "./ShadowMonarchScene";
import { LofiDeskScene } from "./LofiDeskScene";
import { SceneRuntime } from "./runtime";
import styles from "./ProgressScene.module.css";

export interface ProgressSceneProps {
  /** ThemeConfig JSON (validated here; invalid parts are dropped, unusable configs fall back). */
  config: unknown;
  steps: Step[];
  deadline: Deadline;
  now: Date;
  className?: string;
  /** Accessible name; defaults to the theme name. */
  label?: string;
  /** Task title, available to text nodes as {{title}}. Rendered as plain text. */
  title?: string;
  onValidation?: (result: ValidationResult) => void;
  /**
   * Still-image mode (used by /embed/wallpaper): every state is placed at its final value with no
   * transitions and no idle motion, as if reduced motion were on. Ambient particle emitters keep
   * running so the particle canvas has content. Off by default.
   */
  frozen?: boolean;
  /** Optional host override (e.g. mobile Calm Mode) that turns on reduced-motion rendering. */
  reducedMotion?: boolean;
}

export function ProgressScene(props: ProgressSceneProps) {
  const validation = useMemo(() => validateTheme(props.config), [props.config]);
  const derived = useMemo(() => derive(props.steps, props.deadline, props.now), [props.steps, props.deadline, props.now]);
  const reduced = useReducedMotion() || !!props.frozen || !!props.reducedMotion;
  useEffect(() => { props.onValidation?.(validation); }, [validation, props.onValidation]);

  if (validation.config.meta.renderer === "pixel-battle") {
    return (
      <SceneBoundary resetKey={props.config} fallback={<SceneInner {...props} config={fallbackTheme()} />}>
        <PixelBattleScene
          theme={validation.config}
          derived={derived}
          className={props.className}
          label={props.label}
          frozen={props.frozen}
          reducedMotion={reduced}
        />
      </SceneBoundary>
    );
  }

  if (validation.config.meta.renderer === "pixel-zoro") {
    return (
      <SceneBoundary resetKey={props.config} fallback={<SceneInner {...props} config={fallbackTheme()} />}>
        <ZoroWorkoutScene
          theme={validation.config}
          derived={derived}
          className={props.className}
          label={props.label}
          frozen={props.frozen}
          reducedMotion={reduced}
        />
      </SceneBoundary>
    );
  }

  if (validation.config.meta.renderer === "pixel-monarch") {
    return (
      <SceneBoundary resetKey={props.config} fallback={<SceneInner {...props} config={fallbackTheme()} />}>
        <ShadowMonarchScene
          theme={validation.config}
          derived={derived}
          className={props.className}
          label={props.label}
          frozen={props.frozen}
          reducedMotion={reduced}
        />
      </SceneBoundary>
    );
  }

  if (validation.config.meta.renderer === "pixel-lofi") {
    return (
      <SceneBoundary resetKey={props.config} fallback={<SceneInner {...props} config={fallbackTheme()} />}>
        <LofiDeskScene
          theme={validation.config}
          derived={derived}
          className={props.className}
          label={props.label}
          frozen={props.frozen}
          reducedMotion={reduced}
        />
      </SceneBoundary>
    );
  }

  return (
    <SceneBoundary resetKey={props.config} fallback={<SceneInner {...props} config={fallbackTheme()} />}>
      <SceneInner {...props} />
    </SceneBoundary>
  );
}

class SceneBoundary extends Component<{ resetKey: unknown; fallback: ReactNode; children: ReactNode }, { failedFor: unknown }> {
  state = { failedFor: undefined as unknown };
  static getDerivedStateFromError() { return { failedFor: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("[scene-engine] render failed, showing fallback theme", error, info.componentStack);
    this.setState({ failedFor: this.props.resetKey });
  }
  componentDidUpdate(prev: { resetKey: unknown }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failedFor !== undefined) this.setState({ failedFor: undefined });
  }
  render() { return this.state.failedFor !== undefined ? this.props.fallback : this.props.children; }
}

/* ------------------------------------------------------------------ */

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Keeps removed slots rendered (flagged exiting) long enough to animate out. */
function useGhosts(layers: Map<string, SlotLayer>) {
  const prevRef = useRef<Map<string, SlotInfo>>(new Map());
  const ghostsRef = useRef<Map<string, { slot: SlotInfo; until: number }>>(new Map());
  const [, force] = useState(0);
  const current = new Map<string, SlotInfo>();
  for (const l of layers.values()) for (const s of l.slots) current.set(s.key, s);
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  for (const [k, s] of prevRef.current) if (!current.has(k) && !ghostsRef.current.has(k)) ghostsRef.current.set(k, { slot: s, until: now + 700 });
  for (const k of Array.from(ghostsRef.current.keys())) if (current.has(k)) ghostsRef.current.delete(k);
  useLayoutEffect(() => { prevRef.current = current; });
  useEffect(() => {
    if (!ghostsRef.current.size) return;
    const t = setTimeout(() => {
      const n = performance.now();
      for (const [k, g] of ghostsRef.current) if (g.until <= n) ghostsRef.current.delete(k);
      force((x) => x + 1);
    }, 720);
    return () => clearTimeout(t);
  });
  const byLayer = new Map<string, SlotInfo[]>();
  for (const g of ghostsRef.current.values()) {
    const list = byLayer.get(g.slot.layerId) ?? [];
    list.push(g.slot);
    byLayer.set(g.slot.layerId, list);
  }
  return byLayer;
}

interface Tip { key: string; x: number; y: number; labels: string[]; done: boolean[] }

function SceneInner({ config, steps, deadline, now, className, label, title, onValidation, frozen = false, reducedMotion = false }: ProgressSceneProps) {
  const validation = useMemo(() => validateTheme(config), [config]);
  const theme = validation.config;
  useEffect(() => { onValidation?.(validation); }, [validation, onValidation]);

  const derived = useMemo(() => derive(steps, deadline, now), [steps, deadline, now]);
  const reduced = useReducedMotion() || frozen || reducedMotion;
  const prefix = "ps" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const themeKey = useMemo(() => `t${Math.random().toString(36).slice(2, 8)}`, [theme]);
  const structureKey = steps.map((s) => `${s.id}\u0001${s.label}\u0001${s.weight ?? 1}`).join("\u0002");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slotLayers = useMemo(() => buildSlotLayers(theme, steps), [theme, structureKey]);
  const ghosts = useGhosts(slotLayers);

  const { slotStates, stepTargets } = useMemo(() => {
    const { states, stepTargets } = computeSlotStates([...slotLayers.values()].flatMap((l) => l.slots), derived);
    return { slotStates: states, stepTargets };
  }, [slotLayers, derived]);

  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<SceneRuntime | null>(null);

  useLayoutEffect(() => {
    if (!mounted || !svgRef.current) return;
    const rt = new SceneRuntime(svgRef.current, canvasRef.current, theme, reduced, prefix, frozen);
    runtimeRef.current = rt;
    return () => { rt.destroy(); runtimeRef.current = null; };
    // reduced is applied via setReduced below; recreating would replay entrances
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, theme, prefix, frozen]);
  useLayoutEffect(() => { runtimeRef.current?.setReduced(reduced); }, [reduced]);
  useLayoutEffect(() => { runtimeRef.current?.sync({ derived, slots: slotStates, stepTargets }); });

  /* Tooltip ---------------------------------------------------------- */
  const [tip, setTip] = useState<Tip | null>(null);
  const showTip = useCallback((slot: SlotInfo, target: Element) => {
    const box = boxRef.current?.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    if (!box) return;
    setTip({
      key: slot.key,
      x: Math.min(box.width - 12, Math.max(12, r.left + r.width / 2 - box.left)),
      y: Math.max(8, r.top - box.top),
      labels: slot.labels,
      done: slot.stepIds.map((id) => !!derived.stepDone[id]),
    });
  }, [derived]);
  const hideTip = useCallback((key?: string) => setTip((t) => (!key || t?.key === key ? null : t)), []);
  // keep tooltip status in sync when steps change
  useEffect(() => {
    setTip((t) => {
      if (!t) return t;
      for (const l of slotLayers.values()) {
        const s = l.slots.find((x) => x.key === t.key);
        if (s) return { ...t, labels: s.labels, done: s.stepIds.map((id) => !!derived.stepDone[id]) };
      }
      return null;
    });
  }, [derived, slotLayers]);

  /* Render ----------------------------------------------------------- */
  const [vw, vh] = theme.meta.viewBox;
  const pct = Math.round(derived.progress * 100);
  const ctxBase: RenderCtx = { prefix, palette: theme.meta.palette, vars: { vw, vh }, seed: theme.meta.seed, budget: newBudget(), depth: 0, text: { title } };
  const name = toPlainText(label ?? theme.meta.name, LIMITS.themeName + 20);
  const bg = resolvePaint(theme.meta.background, theme.meta.palette, prefix, {});

  return (
    <div
      ref={boxRef}
      className={[styles.scene, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: `${vw} / ${vh}`, background: bg && !bg.startsWith("url(") ? bg : undefined }}
      role="group"
      aria-label={`${name} progress scene`}
    >
      <div
        className={styles.srOnly}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${derived.doneCount} of ${derived.total} steps complete (${pct}%)`}
        aria-label={`${name} progress`}
      />
      {mounted && (
        <svg
          key={themeKey}
          ref={svgRef}
          className={styles.svg}
          viewBox={`0 0 ${vw} ${vh}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => { if (e.target === e.currentTarget) hideTip(); }}
        >
          <defs>{renderDefs(theme.defs, theme.meta.palette, prefix)}</defs>
          <g data-scene-inner="" data-ox={vw / 2} data-oy={vh / 2}>
            {theme.layers.map((layer) => renderLayer(layer, ctxBase, slotLayers, ghosts.get(layer.id), derived, showTip, hideTip))}
            <rect data-flash="" x={0} y={0} width={vw} height={vh} fill="#ffffff" style={HIDDEN} pointerEvents="none" />
          </g>
        </svg>
      )}
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      {tip && (
        <div key={tip.key} className={styles.tip} style={{ left: tip.x, top: tip.y }} role="tooltip">
          {tip.labels.map((l, i) => (
            <div key={i} className={styles.tipRow}>
              <span className={tip.done[i] ? styles.dotDone : styles.dot} aria-hidden="true" />
              <span className={styles.tipLabel}>{l}</span>
              <span className={styles.tipState}>{tip.done[i] ? "Done" : "To do"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

type ShowTip = (slot: SlotInfo, target: Element) => void;
type HideTip = (key?: string) => void;

function wrapLayer(layer: Layer, ctx: RenderCtx, body: ReactNode, extra?: Record<string, unknown>) {
  const opacity = "opacity" in layer && layer.opacity !== undefined ? layer.opacity : undefined;
  const tagged = "tag" in layer && layer.tag ? { "data-tag": layer.tag } : {};
  // (idle layers have their own `origin` setting — a bbox anchor name — which is not a layer pivot)
  const origin = "origin" in layer && Array.isArray(layer.origin) ? { "data-ox": layer.origin[0], "data-oy": layer.origin[1] } : {};
  // Only per-step elements are interactive; decorative layers drawn above them must not swallow hover/tap.
  const g = (
    <g key={layer.id} data-layer={layer.id} opacity={opacity} pointerEvents={layer.kind === "perStepElement" ? undefined : "none"} {...tagged} {...origin} {...extra}>
      {body}
    </g>
  );
  if ("visibleWhen" in layer && layer.visibleWhen !== undefined) {
    return (
      <g key={layer.id} data-when={JSON.stringify(layer.visibleWhen)} data-enter={enterAttr(layer.kind === "links" ? undefined : layer.enter, ctx.vars)} style={HIDDEN}>
        {g}
      </g>
    );
  }
  return g;
}

function renderLayer(layer: Layer, ctx: RenderCtx, slotLayers: Map<string, SlotLayer>, ghosts: SlotInfo[] | undefined, derived: Derived, showTip: ShowTip, hideTip: HideTip): ReactNode {
  const slotLayer = slotLayers.get(layer.id);
  switch (layer.kind) {
    case "links": {
      // One candidate link per ordered pair; exactly the "previous done" ones are visible (scene-core).
      const src = slotLayers.get(layer.of);
      if (!src) return null;
      const links = computeLinks(layer, src.slots).map((l) => {
        const lctx: RenderCtx = { ...ctx, vars: { ...ctx.vars, len: l.len, angle: l.angle } };
        return (
          <g key={l.key} transform={`translate(${fmtN(l.from[0])} ${fmtN(l.from[1])}) rotate(${fmtN(l.angle)})`}>
            <g data-when={JSON.stringify(l.when)} data-enter={enterAttr(layer.enter, lctx.vars)} data-ox={0} data-oy={0} style={HIDDEN}>
              {renderNodes(layer.nodes, lctx, l.key)}
            </g>
          </g>
        );
      });
      return wrapLayer(layer, ctx, links);
    }
    case "shape":
      return wrapLayer(layer, ctx, renderNodes(layer.nodes, ctx, layer.id));

    case "idle":
      return layer.nodes.length ? wrapLayer(layer, ctx, renderNodes(layer.nodes, { ...ctx, idleOwn: layer.id }, layer.id)) : null;

    case "particles":
      return null;

    case "timeReactive": {
      const refsFor = (pred: (t: string) => boolean) =>
        layer.bindings.map((b, i) => (pred(b.target) ? `${layer.id}:${i}` : null)).filter(Boolean).join(" ") || undefined;
      const bindFor = (tags: string[]) => (tags.length ? refsFor((t) => tags.includes(t)) : undefined);
      const whole = refsFor((t) => t === "*");
      return wrapLayer(layer, ctx, renderNodes(layer.nodes, { ...ctx, bindFor }, layer.id), whole ? { "data-bind": whole } : undefined);
    }

    case "pathFollower": {
      const path = layer.showPath ? makeSampler(layer.points, layer.smooth).points.map((p, i) => `${i ? "L" : "M"}${fmtN(p[0])} ${fmtN(p[1])}`).join(" ") : null;
      return wrapLayer(
        layer,
        ctx,
        <>
          {path && layer.showPath && (
            <path d={path} fill="none" stroke={resolvePaint(layer.showPath.stroke, ctx.palette, ctx.prefix, {})} strokeWidth={layer.showPath.strokeWidth} opacity={layer.showPath.opacity} strokeDasharray={layer.showPath.dasharray} strokeLinecap="round" />
          )}
          <g data-follow={layer.id}>{renderNodes(layer.nodes, ctx, layer.id)}</g>
        </>,
      );
    }

    case "fill": {
      const [x, y, w, h] = layer.bounds;
      const clipId = `${ctx.prefix}-clip-${layer.id}`;
      const paint = resolvePaint(layer.paint, ctx.palette, ctx.prefix, {});
      let inner: ReactNode;
      if (layer.mode === "glow") {
        inner = <g data-fill-glow={layer.id} style={HIDDEN}>{layer.nodes.length ? renderNodes(layer.nodes, ctx, layer.id) : <rect x={x} y={y} width={w} height={h} fill={paint} />}</g>;
      } else {
        const vertical = layer.direction === "up" || layer.direction === "down";
        const wavy = layer.mode === "liquid" && layer.direction === "up" && !!layer.wave;
        let d: string;
        if (wavy && layer.wave) {
          const { amplitude: A, wavelength: L } = layer.wave;
          const x0 = x - w * 0.3 - L, x1 = x + w * 1.3 + L * 2;
          const top = y - A * 2;
          d = `M${fmtN(x0)} ${fmtN(top)}`;
          for (let xx = x0; xx < x1; xx += L) d += ` q${L / 4} ${-A} ${L / 2} 0 t${L / 2} 0`;
          d += ` V${fmtN(y + h * 1.4)} H${fmtN(x0)} Z`;
        } else {
          const [rx, ry, rw, rh] = vertical
            ? [x - w * 0.3, layer.direction === "up" ? y : y - h * 0.4, w * 1.6, h * 1.4]
            : [layer.direction === "right" ? x : x - w * 0.4, y - h * 0.3, w * 1.4, h * 1.6];
          d = `M${fmtN(rx)} ${fmtN(ry)} h${fmtN(rw)} v${fmtN(rh)} h${fmtN(-rw)} Z`;
        }
        const tints = layer.tints.map((t, i) => {
          const p = (
            <path
              key={`t${i}`}
              d={d}
              fill={resolvePaint(t.paint, ctx.palette, ctx.prefix, {})}
              stroke={t.stroke ? resolvePaint(t.stroke, ctx.palette, ctx.prefix, {}) : undefined}
              strokeWidth={t.strokeWidth}
              opacity={t.opacity < 1 ? t.opacity : undefined}
            />
          );
          return t.visibleWhen === undefined ? p : (
            <g key={`t${i}`} data-when={JSON.stringify(t.visibleWhen)} data-enter={enterAttr(t.enter, ctx.vars)} style={HIDDEN}>{p}</g>
          );
        });
        const body = <><path d={d} fill={paint} />{tints}</>;
        const shape: ReactNode = wavy ? <g data-fill-wave={layer.id}>{body}</g> : body;
        inner = (
          <g data-fill-slosh={layer.id} data-ox={x + w / 2} data-oy={y + h}>
            <g data-fill-level={layer.id}>{shape}</g>
          </g>
        );
      }
      return wrapLayer(
        layer,
        ctx,
        <>
          <clipPath id={clipId}>{layer.clip.length ? renderNodes(layer.clip, ctx, `${layer.id}-clip`) : <rect x={x} y={y} width={w} height={h} />}</clipPath>
          <g clipPath={`url(#${clipId})`}>{inner}</g>
        </>,
      );
    }

    case "perStepElement": {
      if (!slotLayer) return null;
      const all = [...slotLayer.slots.map((s) => [s, false] as const), ...(ghosts ?? []).map((s) => [s, true] as const)];
      return wrapLayer(layer, ctx, all.map(([slot, exiting]) => renderSlot(layer, slot, exiting, ctx, derived, showTip, hideTip)));
    }
  }
}

function renderSlot(
  layer: Extract<Layer, { kind: "perStepElement" }>,
  slot: SlotInfo,
  exiting: boolean,
  base: RenderCtx,
  derived: Derived,
  showTip: ShowTip,
  hideTip: HideTip,
): ReactNode {
  const el = layer.element;
  const ctx: RenderCtx = { ...base, vars: { ...base.vars, ...slot.vars }, slotKey: slot.key };
  const t = slot.transform;
  const interactive = !slot.filler && !exiting;
  const doneN = slot.stepIds.filter((id) => derived.stepDone[id]).length;
  const aria = interactive
    ? slot.labels.length === 1
      ? `${slot.labels[0]}: ${doneN ? "done" : "to do"}`
      : `${slot.labels.join(", ")}: ${doneN} of ${slot.labels.length} done`
    : undefined;
  const cellSpec = el.cells;

  return (
    <g
      key={slot.key}
      data-slot-wrap=""
      data-slot={slot.key}
      data-tx={fmtN(t.x)}
      data-ty={fmtN(t.y)}
      data-rot={fmtN(t.rotate)}
      data-sc={fmtN(t.scale)}
      data-flip={t.flip}
      data-exiting={exiting ? "" : undefined}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? "img" : undefined}
      aria-label={aria}
      className={interactive ? styles.slot : undefined}
      onPointerEnter={interactive ? (e) => e.pointerType !== "touch" && showTip(slot, e.currentTarget) : undefined}
      onPointerLeave={interactive ? (e) => e.pointerType !== "touch" && hideTip(slot.key) : undefined}
      onPointerDown={interactive ? (e) => { if (e.pointerType === "touch") showTip(slot, e.currentTarget); } : undefined}
      onFocus={interactive ? (e) => showTip(slot, e.currentTarget) : undefined}
      onBlur={interactive ? () => hideTip(slot.key) : undefined}
    >
      <g data-slot-inner="" data-slot={slot.key} data-tag={`element element-${layer.id}`} data-ox={slot.pivot[0]} data-oy={slot.pivot[1]}>
        {interactive && el.hitArea.length > 0 && (
          <g fill="transparent" stroke="none" pointerEvents="all" className={styles.hit}>
            {renderNodes(el.hitArea.map((n) => ({ ...n, fill: "rgba(0,0,0,0)", stroke: undefined, visibleWhen: undefined })), ctx, `${slot.key}-hit`)}
          </g>
        )}
        {renderNodes(el.nodes, ctx, slot.key)}
        {cellSpec && (
          <g transform={cellSpec.transform ? staticTransform(cellSpec.transform, ctx.vars) : undefined}>
          {slot.cells.map((c) => {
            const cctx: RenderCtx = { ...ctx, vars: c.vars };
            const step = c.owner >= 0 ? slot.stepIds[c.owner] : undefined;
            const fillerOn = slot.filler && c.vars.cr2 < cellSpec.fillerOnRatio;
            return (
              <g key={`c${c.index}`}>
                {cellSpec.off.length > 0 && renderNodes(cellSpec.off, cctx, `${slot.key}-off${c.index}`)}
                {fillerOn && renderNodes(cellSpec.on, cctx, `${slot.key}-fon${c.index}`)}
                {step && (
                  <g
                    data-when={JSON.stringify({ step })}
                    data-enter={enterAttr(cellSpec.enter, c.vars)}
                    data-group={`${slot.key}|${step}`}
                    data-rank={c.rank}
                    data-stagger={cellSpec.stagger}
                    data-max={cellSpec.maxDuration}
                    data-cdelay={cellSpec.delay}
                    data-ox={fmtN(c.vars.cx)}
                    data-oy={fmtN(c.vars.cy)}
                    style={HIDDEN}
                  >
                    {renderNodes(cellSpec.on, cctx, `${slot.key}-on${c.index}`)}
                  </g>
                )}
              </g>
            );
          })}
          </g>
        )}
      </g>
    </g>
  );
}

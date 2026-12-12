/**
 * Scene runtime: owns every animated property (transform + opacity only).
 *
 * React renders structure with data-* markers; after each commit the component calls
 * `sync()` and the runtime diffs the new state against the previous one:
 *   data-slot-wrap   per-step element placement (tweened when the layout changes)
 *   data-when        conditional visibility with enter/exit transitions (cells cascade)
 *   data-bind        timeReactive bindings
 *   data-follow      pathFollower position
 *   data-fill-*      fill level, wave, slosh, glow
 *   idle layers      looping ambient motion on tagged nodes
 * and fires step / milestone / finale effects.
 */
import gsap from "gsap";
import type { Binding, Condition, EaseName, Effect, IdleLayer, ThemeConfig, FillLayer, PathFollowerLayer, ParticlesLayer, Enter } from "./schema";
import { evaluateCondition, slotMatches, type Derived, type SlotRuntimeState } from "./derive";
import { clamp, invLerp, lerp, makeSampler, mixColor, type PathSampler, type Pt } from "./math";
import { ParticleSystem } from "./particles";
import { resolvePaint } from "./render";

export interface RuntimeInput {
  derived: Derived;
  slots: Map<string, SlotRuntimeState>;
  stepTargets: Map<string, { slotKey: string; emit: Pt }>;
}

interface TState {
  x: number; y: number; rotate: number; scale: number; sx: number; sy: number;
  flip: number; ox: number; oy: number; opacity: number; base: number; originReady: boolean;
}

export const EASES: Record<EaseName, string> = {
  smooth: "power3.out",
  snappy: "expo.out",
  spring: "back.out(1.6)",
  soft: "sine.inOut",
  linear: "none",
  bounce: "elastic.out(1, 0.55)",
};

const ENTER_DEFAULTS: Record<string, { duration: number; ease: EaseName }> = {
  fade: { duration: 0.4, ease: "smooth" },
  pop: { duration: 0.5, ease: "spring" },
  grow: { duration: 0.75, ease: "smooth" },
  rise: { duration: 0.5, ease: "smooth" },
  draw: { duration: 0.8, ease: "smooth" },
  none: { duration: 0, ease: "linear" },
};

const f3 = (n: number) => (Math.round(n * 1000) / 1000).toString();
type WhenCond = Condition | { step: string } | { link: [string, string, string[]] };

export class SceneRuntime {
  private states = new Map<Element, TState>();
  private vis = new WeakMap<Element, boolean>();
  private wrapTargets = new WeakMap<Element, string>();
  private bindValues = new WeakMap<Element, Map<string, string | number>>();
  /** idle layer id → running motions per element (each entry stops it). */
  private idleRuns = new Map<string, Map<Element, () => void>>();
  /** Damped springs that rotate fills with `slosh` (level changes, pointer, tilt). */
  private springs = new Map<string, { angle: number; vel: number; target: number; layer: FillLayer }>();
  private springOn = false;
  private cleanup: (() => void)[] = [];
  private exiting = new WeakSet<Element>();
  private waves = new WeakSet<Element>();
  private glowInit = new WeakSet<Element>();
  private delayed: gsap.core.Tween[] = [];
  private condCache = new Map<string, WhenCond>();
  private enterCache = new Map<string, Enter>();
  private samplers = new Map<string, PathSampler>();
  private bindings = new Map<string, Binding[]>();
  private layersById = new Map<string, ThemeConfig["layers"][number]>();
  private glowTags: string[];
  private particles: ParticleSystem | null = null;
  private prev: RuntimeInput | null = null;
  private cur: Derived | null = null;
  private first = true;
  private alive = true;

  constructor(
    private root: SVGSVGElement,
    canvas: HTMLCanvasElement | null,
    private theme: ThemeConfig,
    private reduced: boolean,
    private prefix: string,
  ) {
    for (const l of theme.layers) {
      this.layersById.set(l.id, l);
      if (l.kind === "timeReactive") this.bindings.set(l.id, l.bindings);
    }
    const all = [...theme.onStepComplete, ...theme.onStepUndo, ...theme.finale.effects, ...theme.milestones.flatMap((m) => m.effects)];
    // Nodes flashed by glow effects start invisible: the effect's `tag`, or its `target` when that is a tag.
    this.glowTags = Array.from(
      new Set(
        all
          .filter((e): e is Extract<Effect, { type: "glow" | "ripple" }> => e.type === "glow" || e.type === "ripple")
          .flatMap((e) => (e.target === "element" || e.target === "scene" ? [e.tag] : [e.target])),
      ),
    );
    if (canvas) {
      const emitters = new Map(theme.layers.filter((l): l is ParticlesLayer => l.kind === "particles").map((l) => [l.id, l.emitter]));
      this.particles = new ParticleSystem(
        canvas,
        theme.meta.viewBox,
        emitters,
        (c) => {
          const p = resolvePaint(c, theme.meta.palette, prefix, {});
          return !p || p === "none" || p.startsWith("url(") ? theme.meta.palette[0] : p;
        },
        (fillId) => this.surfaceY(fillId),
      );
    }
    for (const l of theme.layers) if (l.kind === "fill" && l.slosh) this.springs.set(l.id, { angle: 0, vel: 0, target: 0, layer: l });
    if (Array.from(this.springs.values()).some((sp) => sp.layer.slosh?.interactive)) this.listenForMotion();
  }

  /* ---------------------------------------------------------------- */
  /* Fill springs: level changes, pointer movement and device tilt     */
  /* ---------------------------------------------------------------- */

  private springParams(l: FillLayer) {
    const dur = l.slosh?.duration ?? 1.4;
    const w = (4 * Math.PI) / dur;
    return { k: w * w, c: 2 * 0.18 * w, w, max: l.slosh?.angle ?? 4 };
  }

  private kick(id: string, strength: number) {
    const sp = this.springs.get(id);
    if (!sp || this.reduced) return;
    const { w, max } = this.springParams(sp.layer);
    sp.vel += clamp(strength, -1, 1) * max * w * 0.9;
    this.startSprings();
  }

  private startSprings() {
    if (this.springOn || !this.alive) return;
    this.springOn = true;
    gsap.ticker.add(this.springTick);
  }

  private springTick = (_t: number, deltaMs: number) => {
    const dt = Math.min(0.05, deltaMs / 1000);
    let busy = false;
    for (const [id, sp] of this.springs) {
      const { k, c, max } = this.springParams(sp.layer);
      sp.vel += (-k * (sp.angle - sp.target) - c * sp.vel) * dt;
      sp.angle = clamp(sp.angle + sp.vel * dt, -max * 1.6, max * 1.6);
      const el = this.root.querySelector(`[data-fill-slosh="${id}"]`);
      if (el) { const s = this.st(el); s.rotate = sp.angle; this.apply(el, s); }
      if (Math.abs(sp.angle - sp.target) > 0.01 || Math.abs(sp.vel) > 0.01) busy = true;
    }
    if (!busy || !this.alive) { gsap.ticker.remove(this.springTick); this.springOn = false; }
  };

  private listenForMotion() {
    const box = this.root.parentElement;
    if (!box || typeof window === "undefined") return;
    let lastX = 0, lastT = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const now = performance.now();
      const dt = (now - lastT) / 1000;
      if (lastT && dt > 0 && dt < 0.2) {
        const v = (e.clientX - lastX) / Math.max(1, box.clientWidth) / dt; // scene widths per second
        if (Math.abs(v) > 0.05) for (const [id, sp] of this.springs) if (sp.layer.slosh?.interactive) this.kick(id, -v * 0.08);
      }
      lastX = e.clientX; lastT = now;
    };
    box.addEventListener("pointermove", onMove);
    this.cleanup.push(() => box.removeEventListener("pointermove", onMove));

    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || this.reduced) return;
      for (const sp of this.springs.values()) {
        if (!sp.layer.slosh?.interactive) continue;
        sp.target = clamp(-e.gamma / 30, -1, 1) * (sp.layer.slosh.angle ?? 4);
      }
      this.startSprings();
    };
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (!DOE) return;
    const attach = () => {
      window.addEventListener("deviceorientation", onTilt);
      this.cleanup.push(() => window.removeEventListener("deviceorientation", onTilt));
    };
    if (typeof DOE.requestPermission === "function") {
      // iOS: permission can only be asked from a user gesture. Ask once, on the first tap on the scene.
      const ask = () => {
        box.removeEventListener("pointerdown", ask);
        DOE.requestPermission!().then((r) => { if (r === "granted" && this.alive) attach(); }).catch(() => {});
      };
      box.addEventListener("pointerdown", ask);
      this.cleanup.push(() => box.removeEventListener("pointerdown", ask));
    } else attach();
  }

  /** Current surface y (scene units) of an upward fill, for confined particles. */
  private surfaceY(fillId: string): number | null {
    const layer = this.layersById.get(fillId);
    if (!layer || layer.kind !== "fill" || layer.direction !== "up") return null;
    const el = this.root.querySelector(`[data-fill-level="${fillId}"]`);
    if (!el) return null;
    const s = this.states.get(el);
    const A = layer.mode === "liquid" && layer.wave ? layer.wave.amplitude : 0;
    return layer.bounds[1] - A + (s ? s.y : layer.bounds[3]);
  }

  setReduced(r: boolean) {
    if (r === this.reduced) return;
    this.reduced = r;
    // Restart idle motion under the new preference
    for (const runs of this.idleRuns.values()) for (const stop of runs.values()) stop();
    this.idleRuns.clear();
    if (r) this.particles?.clear();
    if (this.prev) this.syncIdle();
  }

  /* ---------------------------------------------------------------- */

  sync(input: RuntimeInput) {
    if (!this.alive) return;
    this.cur = input.derived;
    this.prune();
    this.syncWrappers();
    this.syncGlowInit();
    this.syncVisibility(input);
    this.syncBindings(input.derived);
    this.syncFollowers(input.derived);
    this.syncFills(input.derived);
    this.syncIdle();
    this.syncContinuous(input.derived);
    if (!this.first && this.prev) this.fireEvents(this.prev, input);
    this.prev = input;
    this.first = false;
  }

  destroy() {
    this.alive = false;
    this.idleRuns.clear();
    if (this.springOn) gsap.ticker.remove(this.springTick);
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
    for (const [el, s] of this.states) { gsap.killTweensOf(s); gsap.killTweensOf(el); }
    this.states.clear();
    this.delayed.forEach((d) => d.kill());
    this.delayed = [];
    this.particles?.destroy();
  }

  /* ---------------------------------------------------------------- */
  /* Transform/opacity proxies                                         */
  /* ---------------------------------------------------------------- */

  private st(el: Element): TState {
    let s = this.states.get(el);
    if (!s) {
      const ox = el.getAttribute("data-ox"), oy = el.getAttribute("data-oy");
      const op = el.getAttribute("opacity");
      const style = (el as SVGElement).style.opacity;
      const base = op !== null ? parseFloat(op) : 1;
      s = {
        x: 0, y: 0, rotate: 0, scale: 1, sx: 1, sy: 1, flip: 1,
        ox: ox !== null ? parseFloat(ox) : 0, oy: oy !== null ? parseFloat(oy) : 0,
        opacity: style !== "" ? parseFloat(style) : 1,
        base: Number.isFinite(base) ? base : 1,
        originReady: ox !== null && oy !== null,
      };
      this.states.set(el, s);
    }
    return s;
  }

  private origin(el: Element, s: TState, mode: IdleLayer["origin"] = "center") {
    if (s.originReady) return;
    s.originReady = true;
    try {
      const b = (el as SVGGraphicsElement).getBBox();
      s.ox = mode === "left" ? b.x : mode === "right" ? b.x + b.width : b.x + b.width / 2;
      s.oy = mode === "top" ? b.y : mode === "bottom" ? b.y + b.height : b.y + b.height / 2;
    } catch { /* not rendered yet */ }
  }

  private apply(el: Element, s: TState) {
    const sc = s.scale;
    const moved = s.x !== 0 || s.y !== 0 || s.rotate !== 0 || sc !== 1 || s.sx !== 1 || s.sy !== 1 || s.flip !== 1;
    if (moved) {
      let t = `translate(${f3(s.x + s.ox)} ${f3(s.y + s.oy)})`;
      if (s.flip !== 1) t += ` scale(${s.flip} 1)`;
      if (s.rotate) t += ` rotate(${f3(s.rotate)})`;
      if (sc !== 1 || s.sx !== 1 || s.sy !== 1) t += ` scale(${f3(sc * s.sx)} ${f3(sc * s.sy)})`;
      if (s.ox || s.oy) t += ` translate(${f3(-s.ox)} ${f3(-s.oy)})`;
      el.setAttribute("transform", t);
    } else el.removeAttribute("transform");
    (el as SVGElement).style.opacity = f3(clamp(s.opacity * s.base, 0, 1));
  }

  private bound(el: Element, s: TState) {
    return () => this.apply(el, s);
  }

  private prune() {
    for (const [el, s] of this.states) {
      if (!el.isConnected) {
        gsap.killTweensOf(s);
        gsap.killTweensOf(el);
        this.states.delete(el);
        for (const runs of this.idleRuns.values()) runs.delete(el);
      }
    }
  }

  private q<T extends Element = SVGGElement>(sel: string): T[] {
    try {
      return Array.from(this.root.querySelectorAll<T>(sel));
    } catch {
      return []; // selectors are built from validated tags; never let a bad one throw
    }
  }

  /* ---------------------------------------------------------------- */
  /* Per-step element placement                                        */
  /* ---------------------------------------------------------------- */

  private syncWrappers() {
    for (const el of this.q("[data-slot-wrap]")) {
      const d = el.dataset;
      const target = { x: +d.tx!, y: +d.ty!, rotate: +d.rot!, scale: +d.sc! };
      const flip = +d.flip! === -1 ? -1 : 1;
      const sig = `${target.x},${target.y},${target.rotate},${target.scale},${flip}`;
      const s = this.st(el);
      s.originReady = true;
      const prevSig = this.wrapTargets.get(el);
      if (prevSig === undefined) {
        Object.assign(s, target, { flip, opacity: 1 });
        this.apply(el, s);
      } else if (prevSig !== sig) {
        s.flip = flip;
        if (this.reduced) {
          Object.assign(s, target);
          this.apply(el, s);
        } else {
          gsap.to(s, { ...target, duration: 0.75, ease: "power3.inOut", overwrite: "auto", onUpdate: this.bound(el, s) });
        }
      }
      this.wrapTargets.set(el, sig);
      if (el.hasAttribute("data-exiting") && !this.exiting.has(el)) {
        this.exiting.add(el);
        gsap.to(s, { opacity: 0, duration: 0.45, delay: 0.15, ease: "power2.out", overwrite: "auto", onUpdate: this.bound(el, s) });
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Conditional visibility                                            */
  /* ---------------------------------------------------------------- */

  private cond(raw: string): WhenCond {
    let c = this.condCache.get(raw);
    if (c === undefined) {
      try { c = JSON.parse(raw) as WhenCond; } catch { c = "always"; }
      this.condCache.set(raw, c);
    }
    return c;
  }

  private enter(raw: string | undefined): Enter {
    if (!raw) return { type: "fade" };
    let e = this.enterCache.get(raw);
    if (!e) {
      try { e = JSON.parse(raw) as Enter; } catch { e = { type: "fade" }; }
      this.enterCache.set(raw, e);
    }
    return e;
  }

  private syncVisibility(input: RuntimeInput) {
    const { derived, slots } = input;
    const groups = new Map<string, { el: SVGGElement; rank: number; show: boolean }[]>();
    for (const el of this.q("[data-when]")) {
      const c = this.cond(el.dataset.when!);
      let visible: boolean;
      if (el.closest("[data-exiting]")) visible = false;
      else if (typeof c === "object" && "step" in c) visible = !!derived.stepDone[c.step];
      else if (typeof c === "object" && "link" in c) {
        const [a, b, between] = c.link;
        const done = (k: string) => slotMatches("done", slots.get(k));
        visible = done(a) && done(b) && between.every((k) => !done(k));
      }
      else visible = evaluateCondition(c, derived, el.dataset.slot ? slots.get(el.dataset.slot) : undefined);

      const prev = this.vis.get(el);
      this.vis.set(el, visible);
      if (prev === undefined) {
        if (this.first || !visible) this.setVis(el, visible);
        else this.animateVis(el, true, 0);
        continue;
      }
      if (prev === visible) continue;
      const g = el.dataset.group;
      if (g) {
        const list = groups.get(g) ?? [];
        list.push({ el, rank: +(el.dataset.rank ?? 0), show: visible });
        groups.set(g, list);
      } else this.animateVis(el, visible, 0);
    }
    for (const list of groups.values()) {
      const show = list[0].show;
      list.sort((a, b) => (show ? a.rank - b.rank : b.rank - a.rank));
      const first = list[0].el.dataset;
      const max = +(first.max ?? 0.8), stagger = +(first.stagger ?? 0.03), cdelay = +(first.cdelay ?? 0);
      const step = list.length > 1 ? Math.min(stagger, max / (list.length - 1)) : 0;
      list.forEach((item, i) => this.animateVis(item.el, item.show, show ? cdelay + i * step : i * step * 0.5));
    }
  }

  private setVis(el: Element, visible: boolean) {
    const s = this.st(el);
    gsap.killTweensOf(s);
    s.opacity = visible ? 1 : 0;
    s.scale = 1; s.y = 0; s.sx = 1;
    this.apply(el, s);
  }

  private animateVis(el: SVGGElement, show: boolean, extraDelay: number) {
    const e = this.enter(el.dataset.enter);
    const s = this.st(el);
    this.origin(el, s);
    const type = this.reduced && e.type !== "none" ? "fade" : e.type;
    const def = ENTER_DEFAULTS[type];
    const dur = this.reduced ? Math.min(0.35, e.duration ?? def.duration) : e.duration ?? def.duration;
    const onUpdate = this.bound(el, s);
    if (type === "none") { this.setVis(el, show); return; }
    if (show) {
      const delay = (typeof e.delay === "number" ? e.delay : 0) + extraDelay;
      if (s.opacity < 0.02) {
        if (type === "pop") s.scale = e.from ?? 0.3;
        if (type === "grow") s.scale = e.from ?? 0.02;
        if (type === "rise") s.y = e.from ?? 10;
        if (type === "draw") s.sx = e.from ?? 0.001;
        if (type === "fade") { s.scale = 1; s.y = 0; }
        onUpdate();
      }
      const ease = EASES[e.ease ?? def.ease];
      gsap.to(s, { scale: 1, y: 0, sx: 1, duration: dur, delay, ease, overwrite: "auto", onUpdate });
      gsap.to(s, { opacity: 1, duration: type === "fade" ? dur : Math.max(0.12, dur * 0.35), delay, ease: "power1.out", overwrite: "auto", onUpdate });
    } else {
      const d = dur * 0.6;
      const to: gsap.TweenVars = { duration: d, delay: extraDelay, ease: "power2.inOut", overwrite: "auto", onUpdate };
      if (type === "pop") to.scale = 0.5;
      if (type === "grow") to.scale = 0.02;
      if (type === "rise") to.y = (e.from ?? 10) * 0.6;
      if (type === "draw") { to.sx = 0.001; to.duration = dur * 0.8; }
      gsap.to(s, to);
      const late = type === "grow" || type === "draw";
      gsap.to(s, { opacity: 0, duration: late ? d * 0.5 : d * 0.9, delay: extraDelay + (late ? (type === "draw" ? dur * 0.8 - d * 0.5 : d * 0.4) : 0), ease: "power1.out", overwrite: "auto", onUpdate });
    }
  }

  /* Glow-pulse nodes start invisible. */
  private syncGlowInit() {
    if (!this.glowTags.length) return;
    for (const tag of this.glowTags) {
      for (const el of this.q(`[data-tag~="${tag}"]`)) {
        if (this.glowInit.has(el)) continue;
        this.glowInit.add(el);
        const s = this.st(el);
        s.opacity = 0;
        this.apply(el, s);
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* timeReactive bindings                                             */
  /* ---------------------------------------------------------------- */

  private valueAt(b: Binding, x: number): number | string {
    const st = b.stops;
    if (x <= st[0][0]) return st[0][1];
    if (x >= st[st.length - 1][0]) return st[st.length - 1][1];
    for (let i = 1; i < st.length; i++) {
      if (x <= st[i][0]) {
        const [x0, v0] = st[i - 1], [x1, v1] = st[i];
        const t = invLerp(x0, x1, x);
        if (typeof v0 === "number" && typeof v1 === "number") return lerp(v0, v1, t);
        return mixColor(String(v0), String(v1), t);
      }
    }
    return st[st.length - 1][1];
  }

  private syncBindings(d: Derived) {
    for (const el of this.q("[data-bind]")) {
      const refs = el.dataset.bind!.split(" ");
      let cache = this.bindValues.get(el);
      const firstTime = !cache;
      if (!cache) { cache = new Map(); this.bindValues.set(el, cache); }
      for (const ref of refs) {
        const [lid, idx] = ref.split(":");
        const b = this.bindings.get(lid)?.[+idx];
        if (!b) continue;
        let v = this.valueAt(b, d[b.driver]);
        if (b.prop === "fill" && typeof v === "string") {
          const p = resolvePaint(v, this.theme.meta.palette, this.prefix, {});
          v = p && !p.startsWith("url(") ? p : v;
        }
        if (cache.get(ref) === v) continue;
        cache.set(ref, v);
        const dur = this.first || firstTime || this.reduced ? 0 : b.duration;
        if (b.prop === "fill") {
          gsap.to(el, { attr: { fill: String(v) }, duration: dur, ease: "power2.out", overwrite: "auto" });
          continue;
        }
        const s = this.st(el);
        if (b.prop === "rotate" || b.prop === "scale" || b.prop === "scaleX" || b.prop === "scaleY") this.origin(el, s);
        const num = typeof v === "number" ? v : parseFloat(v);
        if (!Number.isFinite(num)) continue;
        const key = b.prop === "scaleX" ? "sx" : b.prop === "scaleY" ? "sy" : b.prop;
        if (dur === 0) { gsap.killTweensOf(s, key); s[key] = num; this.apply(el, s); }
        else gsap.to(s, { [key]: num, duration: dur, ease: "power2.out", overwrite: "auto", onUpdate: this.bound(el, s) });
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* pathFollower                                                      */
  /* ---------------------------------------------------------------- */

  private followT = new WeakMap<Element, { t: number }>();

  private syncFollowers(d: Derived) {
    for (const el of this.q("[data-follow]")) {
      const layer = this.layersById.get(el.dataset.follow!) as PathFollowerLayer | undefined;
      if (!layer) continue;
      let sampler = this.samplers.get(layer.id);
      if (!sampler) { sampler = makeSampler(layer.points, layer.smooth); this.samplers.set(layer.id, sampler); }
      const target = clamp(invLerp(layer.range[0], layer.range[1], d[layer.driver]), 0, 1);
      const s = this.st(el);
      s.originReady = true;
      let p = this.followT.get(el);
      const place = () => {
        const pt = sampler!.at(p!.t);
        s.x = pt.x; s.y = pt.y; s.rotate = layer.orient ? pt.angle : 0;
        this.apply(el, s);
      };
      if (!p) { p = { t: target }; this.followT.set(el, p); place(); continue; }
      if (Math.abs(p.t - target) < 1e-6) continue;
      if (this.reduced || layer.duration === 0) { p.t = target; place(); }
      else gsap.to(p, { t: target, duration: layer.duration, ease: layer.ease ? EASES[layer.ease] : "power2.inOut", overwrite: "auto", onUpdate: place });
    }
  }

  /* ---------------------------------------------------------------- */
  /* fill                                                              */
  /* ---------------------------------------------------------------- */

  private fillLevels = new WeakMap<Element, number>();

  private syncFills(d: Derived) {
    for (const el of this.q("[data-fill-level]")) {
      const layer = this.layersById.get(el.dataset.fillLevel!) as FillLayer | undefined;
      if (!layer) continue;
      const level = clamp(lerp(layer.range[0], layer.range[1], d.progress), 0, 1);
      const prev = this.fillLevels.get(el);
      if (prev === level) continue;
      this.fillLevels.set(el, level);
      const [, , w, h] = layer.bounds;
      const off = 1 - level;
      const target = { x: 0, y: 0 };
      if (layer.direction === "up") target.y = h * off + (layer.mode === "liquid" && layer.wave ? layer.wave.amplitude * 2 * off : 0);
      if (layer.direction === "down") target.y = -h * off;
      if (layer.direction === "right") target.x = -w * off;
      if (layer.direction === "left") target.x = w * off;
      const s = this.st(el);
      s.originReady = true;
      if (prev === undefined || this.reduced) { Object.assign(s, target); this.apply(el, s); }
      else {
        gsap.to(s, { ...target, duration: layer.duration, ease: "power3.out", overwrite: "auto", onUpdate: this.bound(el, s) });
        if (layer.slosh) this.kick(layer.id, level > prev ? 1 : -1);
      }
    }
    for (const el of this.q("[data-fill-wave]")) {
      if (this.waves.has(el) || this.reduced) continue;
      const layer = this.layersById.get(el.dataset.fillWave!) as FillLayer | undefined;
      if (!layer?.wave) continue;
      this.waves.add(el);
      const s = this.st(el);
      s.originReady = true;
      gsap.fromTo(s, { x: 0 }, { x: -layer.wave.wavelength, duration: layer.wave.period, ease: "none", repeat: -1, onUpdate: this.bound(el, s) });
    }
    for (const el of this.q("[data-fill-glow]")) {
      const layer = this.layersById.get(el.dataset.fillGlow!) as FillLayer | undefined;
      if (!layer) continue;
      const o = lerp(layer.opacityRange[0], layer.opacityRange[1], d.progress);
      const s = this.st(el);
      if (Math.abs(s.opacity - o) < 1e-4) continue;
      if (this.first || this.reduced) { s.opacity = o; this.apply(el, s); }
      else gsap.to(s, { opacity: o, duration: layer.duration, ease: "power2.out", overwrite: "auto", onUpdate: this.bound(el, s) });
    }
  }

  /* ---------------------------------------------------------------- */
  /* idle                                                              */
  /* ---------------------------------------------------------------- */

  private syncIdle() {
    const d = this.cur;
    for (const layer of this.theme.layers) {
      if (layer.kind !== "idle") continue;
      let runs = this.idleRuns.get(layer.id);
      if (!runs) { runs = new Map(); this.idleRuns.set(layer.id, runs); }
      const allowed = !this.reduced || layer.motion === "twinkle" || layer.motion === "flicker";
      const active = allowed && (layer.when === undefined || (d ? evaluateCondition(layer.when, d) : false));
      if (!active) {
        for (const stop of runs.values()) stop();
        runs.clear();
        continue;
      }
      const els = layer.target ? this.q(`[data-tag~="${layer.target}"]`) : this.q(`[data-idle-own="${layer.id}"]`);
      for (const el of els) {
        if (runs.has(el)) continue;
        const sampled = layer.sample >= 1 || this.sampleRoll(el, layer.id) < layer.sample;
        runs.set(el, sampled ? this.startIdle(el, layer) ?? (() => {}) : () => {});
      }
    }
  }

  /** Stable per-element roll so a `when` toggle re-animates the same sample. */
  private rolls = new WeakMap<Element, Map<string, number>>();
  private sampleRoll(el: Element, id: string) {
    let m = this.rolls.get(el);
    if (!m) { m = new Map(); this.rolls.set(el, m); }
    let v = m.get(id);
    if (v === undefined) { v = Math.random(); m.set(id, v); }
    return v;
  }

  private startIdle(el: Element, l: IdleLayer): (() => void) | null {
    const s = this.st(el);
    this.origin(el, s, l.origin);
    const period = () => (Array.isArray(l.period) ? l.period[0] + Math.random() * (l.period[1] - l.period[0]) : l.period);
    const onUpdate = this.bound(el, s);
    const a = l.amplitude;
    const slow = this.reduced ? 2 : 1;
    let tw: gsap.core.Tween | null = null;
    switch (l.motion) {
      case "sway": tw = gsap.fromTo(s, { rotate: -a }, { rotate: a, duration: period() / 2, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate }); break;
      case "float": tw = gsap.fromTo(s, { y: -a }, { y: a, duration: period() / 2, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate }); break;
      case "drift": tw = gsap.fromTo(s, { x: -a }, { x: a, duration: period() / 2, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate }); break;
      case "pulse": tw = gsap.fromTo(s, { scale: 1 }, { scale: 1 + a, duration: period() / 2, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate }); break;
      case "travel": tw = gsap.fromTo(s, { x: 0 }, { x: a, duration: period(), ease: "none", repeat: -1, onUpdate }); break;
      case "twinkle": tw = gsap.fromTo(s, { opacity: 1 }, { opacity: l.min, duration: (period() / 2) * slow, ease: "sine.inOut", yoyo: true, repeat: -1, onUpdate }); break;
      case "jitter": {
        let alive = true;
        let pending: gsap.core.Tween | null = null;
        const shake = () => {
          if (!alive || !this.alive || !el.isConnected) return;
          pending = gsap.to(s, {
            rotate: (Math.random() - 0.5) * 2 * a,
            sy: 1 + (Math.random() - 0.5) * a * 0.04,
            sx: 1 + (Math.random() - 0.5) * a * 0.02,
            duration: 0.04 + Math.random() * 0.08 * period(),
            ease: "sine.inOut",
            onUpdate,
            onComplete: shake,
          });
        };
        shake();
        return () => { alive = false; pending?.kill(); gsap.to(s, { rotate: 0, sx: 1, sy: 1, duration: 0.3, ease: "power2.out", onUpdate }); };
      }
      case "flicker": {
        let alive = true;
        let pending: gsap.core.Tween | null = null;
        const flick = () => {
          if (!alive || !this.alive || !el.isConnected) return;
          const dips = 1 + Math.floor(Math.random() * 3);
          const tl = gsap.timeline({ onUpdate, onComplete: () => { pending = gsap.delayedCall(period() * slow * (0.5 + Math.random()), flick); } });
          for (let i = 0; i < dips; i++) {
            tl.to(s, { opacity: l.min + Math.random() * (1 - l.min) * 0.6, duration: 0.05 + Math.random() * 0.08, ease: "none" });
            tl.to(s, { opacity: 1, duration: 0.06 + Math.random() * 0.12, ease: "none" });
          }
          pending = tl as unknown as gsap.core.Tween;
        };
        pending = gsap.delayedCall(Math.random() * period() * 2, flick);
        return () => { alive = false; pending?.kill(); gsap.killTweensOf(s, "opacity"); gsap.to(s, { opacity: 1, duration: 0.3, onUpdate }); };
      }
    }
    if (!tw) return null;
    tw.progress(Math.random());
    const rest: Record<string, number> = { sway: 0, float: 0, drift: 0, travel: 0, pulse: 1, twinkle: 1 };
    const prop = l.motion === "sway" ? "rotate" : l.motion === "float" ? "y" : l.motion === "drift" || l.motion === "travel" ? "x" : l.motion === "pulse" ? "scale" : "opacity";
    return () => {
      tw!.kill();
      if (this.alive && el.isConnected) gsap.to(s, { [prop]: rest[l.motion], duration: 0.4, ease: "power2.out", onUpdate });
    };
  }

  /* ---------------------------------------------------------------- */
  /* Particles & events                                                */
  /* ---------------------------------------------------------------- */

  private syncContinuous(d: Derived) {
    if (!this.particles) return;
    for (const l of this.theme.layers) {
      if (l.kind !== "particles" || !l.continuous) continue;
      const active = !this.reduced && evaluateCondition(l.continuous.when, d);
      const r = l.continuous.rate;
      const rate = typeof r === "number" ? r : lerp(r.range[0], r.range[1], clamp(d[r.driver], 0, 1));
      this.particles.setContinuous(l.id, active && rate > 0, rate, l.continuous.area);
    }
  }

  private fireEvents(prev: RuntimeInput, cur: RuntimeInput) {
    const pd = prev.derived, cd = cur.derived;
    const completed: string[] = [], undone: string[] = [];
    for (const id of Object.keys(cd.stepDone)) {
      if (!(id in pd.stepDone)) continue;
      if (!pd.stepDone[id] && cd.stepDone[id]) completed.push(id);
      if (pd.stepDone[id] && !cd.stepDone[id]) undone.push(id);
    }
    completed.slice(0, 10).forEach((id, k) => this.runEffects(this.theme.onStepComplete, cur, id, k * 0.09));
    undone.slice(0, 10).forEach((id, k) => this.runEffects(this.theme.onStepUndo, cur, id, k * 0.06));
    for (const m of this.theme.milestones) {
      if (pd.progress < m.at && cd.progress >= m.at && !cd.finale) this.runEffects(m.effects, cur, undefined, 0.2);
    }
    if (!pd.finale && cd.finale) this.runEffects(this.theme.finale.effects, cur, undefined, 0.25 + Math.min(0.8, completed.length * 0.09));
  }

  private runEffects(effects: Effect[], input: RuntimeInput, stepId: string | undefined, offset: number) {
    for (const e of effects) {
      const call = gsap.delayedCall(offset + e.delay, () => this.alive && this.runEffect(e, input, stepId));
      this.delayed.push(call);
    }
    if (this.delayed.length > 200) this.delayed = this.delayed.filter((d) => d.isActive() || d.progress() < 1);
  }

  private targets(target: string, input: RuntimeInput, stepId: string | undefined, inner: boolean): Element[] {
    if (target === "element") {
      const t = stepId ? input.stepTargets.get(stepId) : undefined;
      if (!t) return [];
      const sel = inner ? `[data-slot-inner][data-slot="${CSS.escape(t.slotKey)}"]` : `[data-slot-wrap][data-slot="${CSS.escape(t.slotKey)}"]`;
      return this.q(sel);
    }
    if (target === "scene") return this.q("[data-scene-inner]");
    return this.q(`[data-tag~="${target}"]`);
  }

  private runEffect(e: Effect, input: RuntimeInput, stepId: string | undefined) {
    const [vw, vh] = this.theme.meta.viewBox;
    switch (e.type) {
      case "particles": {
        if (this.reduced || !this.particles) return;
        for (let i = 0; i < e.repeat; i++) {
          const fire = () => {
            let x = vw / 2, y = vh / 2;
            if (e.at === "element") {
              const t = stepId ? input.stepTargets.get(stepId) : undefined;
              if (t) [x, y] = t.emit;
            } else if (e.at === "point" && e.point) [x, y] = e.point;
            else if ((e.at === "area" || e.at === "fill") && e.area) {
              let top = e.area[1];
              const bottom = e.area[1] + e.area[3];
              if (e.at === "fill") {
                const em = (this.layersById.get(e.emitter) as ParticlesLayer | undefined)?.emitter;
                const sy = em?.confine ? this.surfaceY(em.confine.fill) : null;
                if (sy !== null) top = Math.max(top, sy + (em?.confine?.margin ?? 1) + 2);
                if (top >= bottom) return;
              }
              x = e.area[0] + Math.random() * e.area[2];
              y = top + Math.random() * (bottom - top);
            }
            this.particles?.burst(e.emitter, x, y, e.count);
          };
          if (i === 0) fire();
          else this.delayed.push(gsap.delayedCall(i * e.interval * (0.8 + Math.random() * 0.4), () => this.alive && fire()));
        }
        return;
      }
      case "pulse":
      case "bounce": {
        for (const el of this.targets(e.target, input, stepId, true)) {
          const s = this.st(el);
          this.origin(el, s);
          const onUpdate = this.bound(el, s);
          if (this.reduced) {
            gsap.timeline({ onUpdate }).to(s, { opacity: 0.6, duration: 0.12 }).to(s, { opacity: 1, duration: 0.3 });
            continue;
          }
          if (e.type === "pulse") {
            gsap.timeline({ onUpdate })
              .to(s, { scale: e.scale, duration: e.duration * 0.3, ease: "power2.out", overwrite: "auto" })
              .to(s, { scale: 1, duration: e.duration * 0.7, ease: "elastic.out(1, 0.5)" });
          } else {
            gsap.timeline({ onUpdate })
              .to(s, { sy: 1 - e.amount, sx: 1 + e.amount * 0.5, duration: e.duration * 0.25, ease: "power2.out", overwrite: "auto" })
              .to(s, { sy: 1, sx: 1, duration: e.duration * 0.75, ease: "elastic.out(1.1, 0.4)" });
          }
        }
        return;
      }
      case "glow": {
        const scope = this.targets(e.target, input, stepId, false);
        const els = e.target === "element" ? scope.flatMap((w) => Array.from(w.querySelectorAll(`[data-tag~="${e.tag}"]`))) : scope;
        for (const el of els) {
          const s = this.st(el);
          const onUpdate = this.bound(el, s);
          gsap.timeline({ onUpdate })
            .to(s, { opacity: e.peak, duration: Math.min(0.18, e.duration * 0.25), ease: "power2.out", overwrite: "auto" })
            .to(s, { opacity: 0, duration: e.duration * 0.75, ease: "power2.inOut" });
        }
        return;
      }
      case "ripple": {
        const scope = this.targets(e.target, input, stepId, false);
        const els = e.target === "element" ? scope.flatMap((w) => Array.from(w.querySelectorAll(`[data-tag~="${e.tag}"]`))) : scope;
        for (const el of els) {
          const s = this.st(el);
          this.origin(el, s);
          const onUpdate = this.bound(el, s);
          gsap.killTweensOf(s);
          s.scale = 1;
          s.opacity = this.reduced ? 0 : e.peak;
          onUpdate();
          if (this.reduced) {
            gsap.timeline({ onUpdate }).to(s, { opacity: e.peak * 0.6, duration: e.duration * 0.25 }).to(s, { opacity: 0, duration: e.duration * 0.75 });
          } else {
            gsap.to(s, { scale: e.scale, duration: e.duration, ease: "power2.out", onUpdate });
            gsap.to(s, { opacity: 0, duration: e.duration, ease: "power1.in", onUpdate });
          }
        }
        return;
      }
      case "flash": {
        const el = this.root.querySelector("[data-flash]");
        if (!el) return;
        const c = resolvePaint(e.color, this.theme.meta.palette, this.prefix, {});
        if (c && !c.startsWith("url(")) el.setAttribute("fill", c);
        const s = this.st(el);
        const onUpdate = this.bound(el, s);
        const peak = this.reduced ? e.peak * 0.5 : e.peak;
        gsap.timeline({ onUpdate })
          .to(s, { opacity: peak, duration: e.duration * 0.2, ease: "power2.out", overwrite: "auto" })
          .to(s, { opacity: 0, duration: e.duration * 0.8, ease: "power2.inOut" });
        return;
      }
    }
  }
}

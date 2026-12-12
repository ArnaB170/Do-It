/**
 * Canvas particle system. One canvas per scene, drawn over the SVG in viewBox units.
 * The loop only runs while particles are alive or a continuous emitter is active.
 */
import type { Emitter } from "./schema";
import { lerp } from "./math";
import { LIMITS } from "./limits";

interface Particle {
  x: number; y: number; vx: number; vy: number;
  age: number; life: number;
  size: number; color: string;
  rot: number; vr: number; phase: number;
  em: Emitter;
}

interface Continuous { rate: number; area: [number, number, number, number]; acc: number }

const MAX_PARTICLES = LIMITS.particlesOnScreen;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class ParticleSystem {
  private ctx: CanvasRenderingContext2D | null;
  private parts: Particle[] = [];
  private continuous = new Map<string, Continuous>();
  private raf = 0;
  private last = 0;
  private scale = 1;
  private dpr = 1;
  private ro: ResizeObserver | null = null;
  private alive = true;

  constructor(
    private canvas: HTMLCanvasElement,
    private vb: [number, number],
    private emitters: Map<string, Emitter>,
    private resolveColor: (c: string) => string,
    /** Current surface y of a fill layer (for `confine`), or null if unknown. */
    private surfaceY: (fillId: string) => number | null = () => null,
  ) {
    this.ctx = canvas.getContext("2d");
    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.scale = w / this.vb[0];
  }

  burst(id: string, x: number, y: number, count?: number) {
    const em = this.emitters.get(id);
    if (!em || !this.alive) return;
    const n = Math.min(LIMITS.particlesPerBurst, count ?? (Array.isArray(em.count) ? Math.round(rnd(em.count[0], em.count[1])) : em.count));
    const shared = em.colorMode === "perBurst" ? this.pickColor(em) : undefined;
    for (let i = 0; i < n && this.parts.length < MAX_PARTICLES; i++) this.spawn(em, x, y, shared);
    this.start();
  }

  private pickColor(em: Emitter) {
    return this.resolveColor(em.colors[Math.floor(Math.random() * em.colors.length)]);
  }

  private spawn(em: Emitter, x: number, y: number, color?: string) {
    const ang = ((em.angle + rnd(-em.spread / 2, em.spread / 2)) * Math.PI) / 180;
    const sp = rnd(em.speed[0], em.speed[1]);
    const jr = em.jitter * Math.sqrt(Math.random()), ja = Math.random() * Math.PI * 2;
    this.parts.push({
      x: x + Math.cos(ja) * jr, y: y + Math.sin(ja) * jr,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      age: 0, life: rnd(em.life[0], em.life[1]),
      size: rnd(em.size[0], em.size[1]),
      color: color ?? this.pickColor(em),
      rot: Math.random() * 360, vr: rnd(em.spin[0], em.spin[1]) * (Math.random() < 0.5 ? -1 : 1),
      phase: Math.random() * Math.PI * 2,
      em,
    });
  }

  setContinuous(id: string, active: boolean, rate: number, area: [number, number, number, number]) {
    if (active) {
      const c = this.continuous.get(id);
      if (c) { c.rate = rate; c.area = area; } else this.continuous.set(id, { rate, area, acc: Math.random() });
      this.start();
    } else this.continuous.delete(id);
  }

  private start() {
    if (this.raf || !this.alive) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.alive || !this.canvas.isConnected) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    for (const [id, c] of this.continuous) {
      const em = this.emitters.get(id);
      if (!em) continue;
      c.acc = Math.min(c.acc + Math.min(c.rate, LIMITS.continuousRate) * dt, 10);
      let top = c.area[1];
      const bottom = c.area[1] + c.area[3];
      if (em.confine) {
        const sy = this.surfaceY(em.confine.fill);
        if (sy !== null) top = Math.max(top, sy + em.confine.margin + 2);
      }
      if (top >= bottom) { c.acc = 0; continue; }
      while (c.acc >= 1 && this.parts.length < MAX_PARTICLES) {
        c.acc -= 1;
        this.spawn(em, c.area[0] + Math.random() * c.area[2], top + Math.random() * (bottom - top));
      }
    }

    const next: Particle[] = [];
    const deaths: Particle[] = [];
    const surfaces = new Map<string, number | null>();
    const surface = (id: string) => {
      if (!surfaces.has(id)) surfaces.set(id, this.surfaceY(id));
      return surfaces.get(id)!;
    };
    for (const p of this.parts) {
      const em = p.em;
      p.age += dt;
      const sy = em.confine ? surface(em.confine.fill) : null;
      if (p.age >= p.life || (sy !== null && p.y < sy + em.confine!.margin)) { if (em.onDeath) deaths.push(p); continue; }
      const k = Math.pow(em.drag, dt);
      p.vx *= k;
      p.vy = p.vy * k + em.gravity * dt;
      p.x += p.vx * dt + (em.wobble ? Math.sin(p.age * em.wobbleSpeed + p.phase) * em.wobble * dt : 0);
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      next.push(p);
    }
    this.parts = next;
    for (const d of deaths) this.burst(d.em.onDeath!, d.x, d.y);

    this.draw();
    if (this.parts.length || this.continuous.size) this.raf = requestAnimationFrame(this.tick);
  };

  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.scale * this.dpr;
    for (const p of this.parts) {
      const em = p.em;
      const k = p.age / p.life;
      const alpha = em.opacity * Math.min(1, k * 10) * Math.pow(1 - k, 0.9);
      if (alpha <= 0.002) continue;
      const size = lerp(p.size, p.size * em.sizeEnd, k);
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = em.blend === "add" ? "lighter" : "source-over";
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      ctx.setTransform(s, 0, 0, s, p.x * s, p.y * s);
      switch (em.shape) {
        case "streak": {
          ctx.lineCap = "round";
          ctx.lineWidth = size;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-p.vx * em.trail, -p.vy * em.trail);
          ctx.stroke();
          break;
        }
        case "ring":
          ctx.lineWidth = Math.max(0.4, size * 0.25);
          ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.stroke();
          break;
        case "spark":
          ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = alpha * 0.18;
          ctx.beginPath(); ctx.arc(0, 0, size * 1.15, 0, Math.PI * 2); ctx.fill();
          break;
        case "circle":
          ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2); ctx.fill();
          break;
        default: {
          ctx.rotate((p.rot * Math.PI) / 180);
          ctx.beginPath();
          if (em.shape === "square") ctx.rect(-size / 2, -size / 2, size, size);
          else if (em.shape === "petal") ctx.ellipse(0, 0, size * 0.6, size * 0.34, 0, 0, Math.PI * 2);
          else if (em.shape === "leaf") {
            ctx.moveTo(-size * 0.6, 0);
            ctx.quadraticCurveTo(0, -size * 0.42, size * 0.6, 0);
            ctx.quadraticCurveTo(0, size * 0.42, -size * 0.6, 0);
          } else if (em.shape === "star") {
            const r = size * 0.6, q = size * 0.14;
            ctx.moveTo(0, -r); ctx.quadraticCurveTo(q, -q, r, 0); ctx.quadraticCurveTo(q, q, 0, r);
            ctx.quadraticCurveTo(-q, q, -r, 0); ctx.quadraticCurveTo(-q, -q, 0, -r);
          }
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  clear() {
    this.parts = [];
    this.continuous.clear();
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  destroy() {
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.clear();
  }
}

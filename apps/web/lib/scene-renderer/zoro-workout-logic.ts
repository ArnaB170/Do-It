/**
 * Pure simulation and workout escalation choreography for the 16-bit "Zoro's Workout" theme.
 * Zero framework dependencies so web, Vitest, and native Android mirror the exact same rules.
 */
import type { Derived } from "@do-it/scene-core";

export type ZoroTier = "sleeping" | "warmup" | "heavy" | "overdrive" | "complete" | "overdue";
export type ZoroPose =
  | "sleep0"
  | "sleep1"
  | "pushup0"
  | "pushup1"
  | "lift0"
  | "lift1"
  | "overdrive0"
  | "overdrive1"
  | "victory"
  | "tired";

export interface ZoroStatus {
  tier: ZoroTier;
  progress: number;
  timeUsed: number;
  intensity: number; // 0..100 numeric readout
  weightKg: number;
  weightLabel: string;
  bandanaOn: boolean;
  bpm: number;
}

export interface ZoroParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface ZoroPopup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ZoroSimState {
  elapsed: number;
  repPhase: number;
  pose: ZoroPose;
  repsDone: number;
  intensityVis: number;
  shakeMag: number;
  surgeTimer: number; // >0 active emerald-gold Haki power-up burst on step complete
  wakeBurstTimer: number; // >0 wake-up "!" alert when transitioning from sleep -> warmup
  slashTimer: number; // >0 Santoryu diagonal triple-slash on task completion!
  shockwaveProgress: number; // 0..1 expanding ground deck ring
  flashAlpha: number;
  zzzTimer: number;
  particles: ZoroParticle[];
  popups: ZoroPopup[];
}

export const ZORO_W = 300;
export const ZORO_H = 200;
export const ZORO_GROUND_Y = 174;
export const ZORO_CENTER_X = 148;

/** Maps task progress and deadline status into Zoro's workout intensity tier. */
export function computeZoroStatus(
  d: Pick<Derived, "progress" | "timeUsed" | "finale">,
): ZoroStatus {
  const progress = Math.max(0, Math.min(1, Number.isFinite(d.progress) ? d.progress : 0));
  const timeUsed = Math.max(0, Math.min(1, Number.isFinite(d.timeUsed) ? d.timeUsed : 0));
  const intensity = Math.round(progress * 100);

  if (d.finale) {
    return {
      tier: "complete",
      progress: 1,
      timeUsed,
      intensity: 100,
      weightKg: 4000,
      weightLabel: "MAX",
      bandanaOn: true,
      bpm: 185,
    };
  }
  if (timeUsed >= 1) {
    return {
      tier: "overdue",
      progress,
      timeUsed: 1,
      intensity,
      weightKg: progress > 0.66 ? 4000 : progress > 0.33 ? 2000 : progress > 0 ? 500 : 0,
      weightLabel: progress > 0 ? `${Math.round(progress * 100)}%` : "REST",
      bandanaOn: progress > 0.66,
      bpm: 110,
    };
  }
  if (progress <= 0) {
    return {
      tier: "sleeping",
      progress: 0,
      timeUsed,
      intensity: 0,
      weightKg: 0,
      weightLabel: "ZZZ",
      bandanaOn: false,
      bpm: 56,
    };
  }
  if (progress <= 0.33) {
    return {
      tier: "warmup",
      progress,
      timeUsed,
      intensity,
      weightKg: 500,
      weightLabel: "500 KG",
      bandanaOn: false,
      bpm: 118,
    };
  }
  if (progress <= 0.66) {
    return {
      tier: "heavy",
      progress,
      timeUsed,
      intensity,
      weightKg: 2000,
      weightLabel: "2 TON",
      bandanaOn: false,
      bpm: 148,
    };
  }
  return {
    tier: "overdrive",
    progress,
    timeUsed,
    intensity,
    weightKg: 4000,
    weightLabel: "4 TON",
    bandanaOn: true,
    bpm: 176,
  };
}

/** Zoro's speech bubble copy reflecting sleep, escalation, completion, and overdue states. */
export function zoroSpeechText(status: Pick<ZoroStatus, "tier">): string {
  switch (status.tier) {
    case "sleeping":
      return "Zzz... The more you complete, the harder I work!";
    case "warmup":
      return "Hmph... The more you complete, the harder I work!";
    case "heavy":
      return "2 tons! Keep ticking steps and I'll lift heavier!";
    case "overdrive":
      return "Bandana's on! Finish strong-full power!";
    case "complete":
      return "Hmph... Nothing happened. Every step done!";
    case "overdue":
      return "Oi! Time's up-reset the clock and let's finish!";
  }
}

export function createZoroSim(status: ZoroStatus): ZoroSimState {
  const initialPose: ZoroPose =
    status.tier === "sleeping"
      ? "sleep0"
      : status.tier === "warmup"
        ? "pushup0"
        : status.tier === "heavy"
          ? "lift0"
          : status.tier === "overdrive"
            ? "overdrive0"
            : status.tier === "complete"
              ? "victory"
              : "tired";
  return {
    elapsed: 0,
    repPhase: 0,
    pose: initialPose,
    repsDone: 0,
    intensityVis: status.intensity,
    shakeMag: 0,
    surgeTimer: 0,
    wakeBurstTimer: 0,
    slashTimer: 0,
    shockwaveProgress: 0,
    flashAlpha: 0,
    zzzTimer: 0,
    particles: [],
    popups: [],
  };
}

function spawnBurst(
  sim: ZoroSimState,
  x: number,
  y: number,
  palette: readonly string[],
  count: number,
  speed: number,
) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + ((sim.elapsed * 13 + i) % 1) * 0.4;
    const spd = speed * (0.4 + (((i * 23 + 5) % 10) / 10) * 0.85);
    sim.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 16,
      size: i % 3 === 0 ? 3 : 2,
      color: palette[i % palette.length],
      life: 0,
      maxLife: 0.35 + (i % 4) * 0.12,
      gravity: 85,
    });
  }
}

/** Triggers a wake-up alert or Haki power-up surge whenever the user finishes a step. */
export function triggerZoroPowerUp(
  sim: ZoroSimState,
  prevTier: ZoroTier,
  nextStatus: ZoroStatus,
): void {
  sim.surgeTimer = 1.15;
  sim.shockwaveProgress = 0.03;
  sim.shakeMag = nextStatus.tier === "overdrive" ? 4.8 : 3.2;

  if (prevTier === "sleeping" && nextStatus.tier !== "sleeping") {
    sim.wakeBurstTimer = 1.0;
    sim.popups.push({
      text: "WAKE UP!",
      x: ZORO_CENTER_X,
      y: ZORO_GROUND_Y - 70,
      color: "#ffd23f",
      life: 0,
      maxLife: 1.2,
    });
    spawnBurst(sim, ZORO_CENTER_X, ZORO_GROUND_Y - 18, ["#ffd23f", "#f7f4eb", "#53bf5a"], 14, 72);
    return;
  }

  if (nextStatus.tier === "complete") {
    triggerZoroComplete(sim);
    return;
  }

  const label =
    nextStatus.tier === "overdrive"
      ? "4 TON HAKI!"
      : nextStatus.tier === "heavy"
        ? "2 TON LIFT!"
        : "500 KG!";
  const popCol = nextStatus.tier === "overdrive" ? "#78e67e" : "#ffd23f";
  sim.popups.push({
    text: label,
    x: ZORO_CENTER_X,
    y: ZORO_GROUND_Y - 74,
    color: popCol,
    life: 0,
    maxLife: 1.2,
  });
  spawnBurst(
    sim,
    ZORO_CENTER_X,
    ZORO_GROUND_Y - 18,
    nextStatus.tier === "overdrive"
      ? ["#78e67e", "#c75cd4", "#ffd23f", "#1c1d28"]
      : ["#ffd23f", "#53bf5a", "#f7f4eb"],
    16,
    88,
  );
}

/** Triggers Zoro's dramatic Santoryu triple-slash completion climax. */
export function triggerZoroComplete(sim: ZoroSimState): void {
  sim.slashTimer = 1.45;
  sim.surgeTimer = 1.6;
  sim.flashAlpha = 0.85;
  sim.shakeMag = 6.2;
  sim.shockwaveProgress = 0.02;
  sim.popups.push({
    text: "SANTORYU!",
    x: ZORO_CENTER_X,
    y: ZORO_GROUND_Y - 78,
    color: "#78e67e",
    life: 0,
    maxLife: 1.35,
  });
  spawnBurst(sim, ZORO_CENTER_X, ZORO_GROUND_Y - 20, ["#78e67e", "#ffd23f", "#f7f4eb", "#c75cd4"], 26, 128);
}

export function stepZoroSim(sim: ZoroSimState, status: ZoroStatus, rawDt: number): void {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  sim.elapsed += dt;

  // Smooth intensity HUD bar
  const rate = 1 - Math.exp(-dt * 10);
  sim.intensityVis += (status.intensity - sim.intensityVis) * rate;

  sim.shakeMag = Math.max(0, sim.shakeMag - dt * 16);
  sim.surgeTimer = Math.max(0, sim.surgeTimer - dt);
  sim.wakeBurstTimer = Math.max(0, sim.wakeBurstTimer - dt);
  sim.slashTimer = Math.max(0, sim.slashTimer - dt);
  sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 2.6);

  if (sim.shockwaveProgress > 0) {
    sim.shockwaveProgress += dt * 1.9;
    if (sim.shockwaveProgress >= 1) sim.shockwaveProgress = 0;
  }

  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const pt = sim.particles[i];
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life += dt;
    if (pt.life >= pt.maxLife) sim.particles.splice(i, 1);
  }

  for (let i = sim.popups.length - 1; i >= 0; i--) {
    const pop = sim.popups[i];
    pop.y -= 17 * dt;
    pop.life += dt;
    if (pop.life >= pop.maxLife) sim.popups.splice(i, 1);
  }

  // Rep tempo escalates visibly with task progress!
  const prevPhase = sim.repPhase;
  switch (status.tier) {
    case "sleeping": {
      sim.repPhase += dt * 1.1;
      sim.pose = Math.sin(sim.repPhase) > 0 ? "sleep0" : "sleep1";
      sim.zzzTimer += dt;
      if (sim.zzzTimer >= 1.1) {
        sim.zzzTimer = 0;
        sim.popups.push({
          text: Math.floor(sim.elapsed) % 2 === 0 ? "Zzz" : "zZ",
          x: ZORO_CENTER_X + 20,
          y: ZORO_GROUND_Y - 46,
          color: "#d4ecff",
          life: 0,
          maxLife: 1.5,
        });
      }
      break;
    }
    case "warmup": {
      const speed = 2.6 + status.progress * 2.2;
      sim.repPhase += dt * speed;
      const s = Math.sin(sim.repPhase);
      sim.pose = s > 0 ? "pushup1" : "pushup0";
      if (Math.sin(prevPhase) <= 0 && s > 0) {
        sim.repsDone++;
        sim.particles.push({
          x: ZORO_CENTER_X - 8 + ((sim.repsDone * 7) % 16),
          y: ZORO_GROUND_Y - 12,
          vx: (sim.repsDone % 2 === 0 ? 1 : -1) * 14,
          vy: -18,
          size: 2,
          color: "#9ae3ff",
          life: 0,
          maxLife: 0.45,
          gravity: 65,
        });
      }
      break;
    }
    case "heavy": {
      const speed = 3.2 + (status.progress - 0.33) * 3.0;
      sim.repPhase += dt * speed;
      const s = Math.sin(sim.repPhase);
      sim.pose = s > 0 ? "lift1" : "lift0";
      if (Math.sin(prevPhase) <= 0 && s > 0) {
        sim.repsDone++;
        sim.shakeMag = Math.max(sim.shakeMag, 1.4);
        spawnBurst(sim, ZORO_CENTER_X, ZORO_GROUND_Y - 2, ["#b89772", "#ffd23f", "#9ae3ff"], 4, 34);
      }
      break;
    }
    case "overdrive": {
      const speed = 4.6 + (status.progress - 0.66) * 4.5;
      sim.repPhase += dt * speed;
      const s = Math.sin(sim.repPhase);
      sim.pose = s > 0 ? "overdrive1" : "overdrive0";
      if (Math.sin(prevPhase) <= 0 && s > 0) {
        sim.repsDone++;
        sim.shakeMag = Math.max(sim.shakeMag, 2.5);
        spawnBurst(sim, ZORO_CENTER_X, ZORO_GROUND_Y - 18, ["#78e67e", "#c75cd4", "#ffd23f"], 6, 56);
      }
      // Ambient rising Haki embers during Overdrive
      if (Math.floor(prevPhase * 3) !== Math.floor(sim.repPhase * 3)) {
        sim.particles.push({
          x: ZORO_CENTER_X - 16 + ((sim.elapsed * 73) % 32),
          y: ZORO_GROUND_Y - 4,
          vx: (((sim.elapsed * 29) % 10) - 5) * 2,
          vy: -(24 + ((sim.elapsed * 17) % 18)),
          size: 2,
          color: Math.floor(sim.elapsed * 10) % 2 === 0 ? "#78e67e" : "#c75cd4",
          life: 0,
          maxLife: 0.75,
          gravity: -10,
        });
      }
      break;
    }
    case "complete": {
      sim.pose = "victory";
      if (Math.floor((sim.elapsed - dt) * 6) !== Math.floor(sim.elapsed * 6)) {
        sim.particles.push({
          x: 28 + ((sim.elapsed * 113) % 244),
          y: ZORO_GROUND_Y - 2,
          vx: (((sim.elapsed * 37) % 10) - 5) * 1.4,
          vy: -(18 + ((sim.elapsed * 19) % 14)),
          size: 2,
          color: Math.floor(sim.elapsed * 8) % 2 === 0 ? "#78e67e" : "#ffd23f",
          life: 0,
          maxLife: 1.5,
          gravity: -4,
        });
      }
      break;
    }
    case "overdue": {
      sim.pose = "tired";
      if (Math.floor((sim.elapsed - dt) * 3) !== Math.floor(sim.elapsed * 3)) {
        sim.particles.push({
          x: ZORO_CENTER_X + (((sim.elapsed * 23) % 8) - 4),
          y: ZORO_GROUND_Y - 26,
          vx: 4,
          vy: -14,
          size: 2,
          color: "#d9e2ec",
          life: 0,
          maxLife: 0.9,
          gravity: -2,
        });
      }
      break;
    }
  }
}

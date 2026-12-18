/**
 * Pure simulation and combat choreography for the 16-bit "Naruto vs Pain" battle scene.
 * Framework-free so web, mobile tests, and native Kotlin can mirror the exact same rules.
 */
import type { Derived } from "@do-it/scene-core";

export type BattleOutcome = "ongoing" | "naruto-wins" | "pain-wins";
export type FighterSide = "naruto" | "pain";

export type NarutoPose = "idle0" | "idle1" | "dash" | "strike" | "hurt" | "victory" | "down";
export type PainPose = "idle0" | "idle1" | "advance" | "attack" | "hurt" | "victory" | "down";

export type BattleMode =
  | "exchange"
  | "naruto-special"
  | "pain-counter"
  | "naruto-finale"
  | "pain-finale"
  | "naruto-victory-loop"
  | "pain-victory-loop";

export interface BattleHealth {
  narutoHp: number;
  painHp: number;
  outcome: BattleOutcome;
  dominant: FighterSide;
  progress: number;
  timeUsed: number;
  pace: number;
}

export interface BattleProjectile {
  kind: "kunai" | "rod" | "rasenshuriken";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface BattleParticle {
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

export interface BattlePopup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleAfterimage {
  side: FighterSide;
  x: number;
  y: number;
  pose: string;
  alpha: number;
}

export interface BattleSimState {
  mode: BattleMode;
  modeTime: number;
  modeDur: number;
  exchangeCycle: number;
  elapsed: number;

  // Positions on 300x200 logical stage (fighter center X, ground Y)
  narutoX: number;
  narutoY: number;
  painX: number;
  painY: number;
  narutoPose: NarutoPose;
  painPose: PainPose;

  // Smooth HP & delayed white/gold damage trails
  narutoHpVis: number;
  narutoTrailHp: number;
  painHpVis: number;
  painTrailHp: number;

  // Combat feedback & VFX
  hitstop: number;
  shakeMag: number;
  narutoFlash: number;
  painFlash: number;
  rasenganCharge: number; // 0..1 active Rasengan size/glow on Naruto's palm
  rasenganX: number;
  rasenganY: number;
  clashX: number;
  clashY: number;
  clashTimer: number;
  shockwaveX: number;
  shockwaveY: number;
  shockwaveProgress: number; // 0 = off, >0..1 expanding ring
  shockwaveColor: "cyan" | "purple";
  koFlash: number;
  koText: string;

  projectiles: BattleProjectile[];
  particles: BattleParticle[];
  popups: BattlePopup[];
  afterimages: BattleAfterimage[];
}

export const BATTLE_W = 300;
export const BATTLE_H = 200;
export const GROUND_Y = 166;
const NARUTO_BASE_X = 86;
const PAIN_BASE_X = 214;

/** Maps task progress & deadline timeUsed into fighter HP bars and dominance. */
export function computeBattleHealth(
  d: Pick<Derived, "progress" | "timeUsed" | "pace" | "finale">,
): BattleHealth {
  const progress = Math.max(0, Math.min(1, Number.isFinite(d.progress) ? d.progress : 0));
  const timeUsed = Math.max(0, Math.min(1, Number.isFinite(d.timeUsed) ? d.timeUsed : 0));
  const pace = progress - timeUsed;

  if (d.finale) {
    const narutoHp = Math.max(20, Math.round((1 - timeUsed * 0.65) * 100));
    return {
      narutoHp,
      painHp: 0,
      outcome: "naruto-wins",
      dominant: "naruto",
      progress: 1,
      timeUsed,
      pace: 1 - timeUsed,
    };
  }

  if (timeUsed >= 1) {
    const painHp = Math.max(15, Math.round((1 - progress) * 100));
    return {
      narutoHp: 0,
      painHp,
      outcome: "pain-wins",
      dominant: "pain",
      progress,
      timeUsed: 1,
      pace: progress - 1,
    };
  }

  const painHp = Math.max(1, Math.round((1 - progress) * 100));
  const narutoHp = Math.max(1, Math.round((1 - timeUsed) * 100));
  return {
    narutoHp,
    painHp,
    outcome: "ongoing",
    dominant: narutoHp >= painHp ? "naruto" : "pain",
    progress,
    timeUsed,
    pace,
  };
}

/** Exact bubble dialogue above Naruto based on current battle dominance & outcome. */
export function battleSpeechText(h: Pick<BattleHealth, "narutoHp" | "painHp" | "outcome">): string {
  if (h.outcome === "naruto-wins") {
    return "Yeahhh! We beat Pain and finished the task!";
  }
  if (h.outcome === "pain-wins") {
    return "Reset the deadline... I won't give up!";
  }
  if (h.narutoHp < h.painHp) {
    return "Complete the task and help me win!";
  }
  return "Yeahhh! Let's keep this pace and finish the task!";
}

export function createBattleSim(health: BattleHealth): BattleSimState {
  const initialMode: BattleMode =
    health.outcome === "naruto-wins"
      ? "naruto-victory-loop"
      : health.outcome === "pain-wins"
        ? "pain-victory-loop"
        : "exchange";
  const sim: BattleSimState = {
    mode: initialMode,
    modeTime: 0,
    modeDur: initialMode === "exchange" ? 2.6 : 4.0,
    exchangeCycle: 0,
    elapsed: 0,
    narutoX: health.outcome === "naruto-wins" ? 132 : health.outcome === "pain-wins" ? 66 : NARUTO_BASE_X,
    narutoY: GROUND_Y,
    painX: health.outcome === "naruto-wins" ? 228 : health.outcome === "pain-wins" ? 170 : PAIN_BASE_X,
    painY: health.outcome === "pain-wins" ? GROUND_Y - 18 : GROUND_Y,
    narutoPose: health.outcome === "naruto-wins" ? "victory" : health.outcome === "pain-wins" ? "down" : "idle0",
    painPose: health.outcome === "naruto-wins" ? "down" : health.outcome === "pain-wins" ? "victory" : "idle0",
    narutoHpVis: health.narutoHp,
    narutoTrailHp: health.narutoHp,
    painHpVis: health.painHp,
    painTrailHp: health.painHp,
    hitstop: 0,
    shakeMag: 0,
    narutoFlash: 0,
    painFlash: 0,
    rasenganCharge: 0,
    rasenganX: 0,
    rasenganY: 0,
    clashX: 0,
    clashY: 0,
    clashTimer: 0,
    shockwaveX: 0,
    shockwaveY: 0,
    shockwaveProgress: 0,
    shockwaveColor: "cyan",
    koFlash: 0,
    koText:
      health.outcome === "naruto-wins"
        ? "NARUTO WINS!"
        : health.outcome === "pain-wins"
          ? "PAIN WINS"
          : "",
    projectiles: [],
    particles: [],
    popups: [],
    afterimages: [],
  };
  return sim;
}

function spawnDust(sim: BattleSimState, x: number, y: number, dir: number, count = 5) {
  for (let i = 0; i < count; i++) {
    const s = ((sim.elapsed * 37 + i * 19) % 10) / 10;
    sim.particles.push({
      x: x + (s - 0.5) * 10,
      y: y - 2 - i,
      vx: dir * (18 + s * 28),
      vy: -(10 + s * 20),
      size: i % 2 === 0 ? 3 : 2,
      color: i % 3 === 0 ? "#857a94" : "#5b5169",
      life: 0,
      maxLife: 0.35 + s * 0.25,
      gravity: 40,
    });
  }
}

function spawnSparks(
  sim: BattleSimState,
  x: number,
  y: number,
  palette: readonly string[],
  count: number,
  speed = 70,
) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((sim.elapsed * 7 + i) % 1) * 0.35;
    const spd = speed * (0.45 + (((i * 29 + 7) % 10) / 10) * 0.85);
    sim.particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 12,
      size: i % 3 === 0 ? 3 : 2,
      color: palette[i % palette.length],
      life: 0,
      maxLife: 0.32 + (i % 4) * 0.1,
      gravity: 95,
    });
  }
}

/** Triggers Naruto's signature Rasengan combo strike when a step completes. */
export function triggerStepHit(sim: BattleSimState, damagePct: number): void {
  if (sim.mode === "naruto-finale" || sim.mode === "pain-finale") return;
  sim.mode = "naruto-special";
  sim.modeTime = 0;
  sim.modeDur = 1.38;
  sim.hitstop = 0;
  sim.rasenganCharge = 0.25;
  sim.clashTimer = 0;
  sim.shockwaveProgress = 0;
  sim.koText = "";
  const dmg = Math.max(5, Math.round(damagePct));
  sim.popups.push({
    text: `RASENGAN -${dmg}`,
    x: Math.min(248, Math.max(92, sim.painX - 8)),
    y: GROUND_Y - 46,
    color: "#55d8ff",
    life: 0,
    maxLife: 1.25,
  });
}

/** Triggers Pain's quick Shinra Tensei counter when a user unchecks a step. */
export function triggerUndoCounter(sim: BattleSimState): void {
  if (sim.mode === "naruto-finale" || sim.mode === "pain-finale") return;
  sim.mode = "pain-counter";
  sim.modeTime = 0;
  sim.modeDur = 0.98;
  sim.hitstop = 0;
  sim.rasenganCharge = 0;
  sim.shockwaveX = sim.painX - 10;
  sim.shockwaveY = sim.painY - 22;
  sim.shockwaveProgress = 0.02;
  sim.shockwaveColor = "purple";
  sim.popups.push({
    text: "ALMIGHTY PUSH!",
    x: Math.max(55, sim.narutoX + 12),
    y: GROUND_Y - 48,
    color: "#c9a6ff",
    life: 0,
    maxLife: 1.0,
  });
}

/** Triggers the epic victory or defeat finisher sequence. */
export function triggerFinalBlow(sim: BattleSimState, outcome: Exclude<BattleOutcome, "ongoing">): void {
  sim.hitstop = 0;
  sim.projectiles = [];
  sim.afterimages = [];
  sim.koFlash = 0;
  if (outcome === "naruto-wins") {
    sim.mode = "naruto-finale";
    sim.modeTime = 0;
    sim.modeDur = 1.9;
    sim.koText = "NARUTO WINS!";
    sim.popups.push({
      text: "RASENSHURIKEN!",
      x: 150,
      y: GROUND_Y - 58,
      color: "#ffe866",
      life: 0,
      maxLife: 1.3,
    });
  } else {
    sim.mode = "pain-finale";
    sim.modeTime = 0;
    sim.modeDur = 1.9;
    sim.koText = "PAIN WINS";
    sim.popups.push({
      text: "SHINRA TENSEI!",
      x: 150,
      y: GROUND_Y - 60,
      color: "#c9a6ff",
      life: 0,
      maxLife: 1.3,
    });
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function stepBattleSim(sim: BattleSimState, health: BattleHealth, rawDt: number): void {
  const dt = clamp(rawDt, 0, 0.05);
  sim.elapsed += dt;

  // Smooth HP & delayed damage-drain bar trails
  const hpRate = 1 - Math.exp(-dt * 12);
  const trailRate = 1 - Math.exp(-dt * 3.2);
  sim.narutoHpVis += (health.narutoHp - sim.narutoHpVis) * hpRate;
  sim.painHpVis += (health.painHp - sim.painHpVis) * hpRate;
  if (sim.narutoTrailHp < sim.narutoHpVis) sim.narutoTrailHp = sim.narutoHpVis;
  else sim.narutoTrailHp += (health.narutoHp - sim.narutoTrailHp) * trailRate;
  if (sim.painTrailHp < sim.painHpVis) sim.painTrailHp = sim.painHpVis;
  else sim.painTrailHp += (health.painHp - sim.painTrailHp) * trailRate;

  // Decay transient timers even during hitstop
  sim.shakeMag = Math.max(0, sim.shakeMag - dt * 18);
  sim.narutoFlash = Math.max(0, sim.narutoFlash - dt * 4.5);
  sim.painFlash = Math.max(0, sim.painFlash - dt * 4.5);
  sim.clashTimer = Math.max(0, sim.clashTimer - dt);
  sim.koFlash = Math.max(0, sim.koFlash - dt * 2.4);

  if (sim.shockwaveProgress > 0) {
    sim.shockwaveProgress += dt * 1.9;
    if (sim.shockwaveProgress >= 1) sim.shockwaveProgress = 0;
  }

  // Update afterimages
  for (let i = sim.afterimages.length - 1; i >= 0; i--) {
    sim.afterimages[i].alpha -= dt * 3.6;
    if (sim.afterimages[i].alpha <= 0) sim.afterimages.splice(i, 1);
  }

  // Update projectiles
  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const p = sim.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life += dt;
    if (p.life >= p.maxLife || p.x < -30 || p.x > BATTLE_W + 30) {
      sim.projectiles.splice(i, 1);
    }
  }

  // Update particles
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const p = sim.particles[i];
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life += dt;
    if (p.life >= p.maxLife) sim.particles.splice(i, 1);
  }

  // Update floating popups
  for (let i = sim.popups.length - 1; i >= 0; i--) {
    const pop = sim.popups[i];
    pop.y -= 18 * dt;
    pop.life += dt;
    if (pop.life >= pop.maxLife) sim.popups.splice(i, 1);
  }

  if (sim.hitstop > 0) {
    sim.hitstop = Math.max(0, sim.hitstop - dt);
    return;
  }

  const prevT = sim.modeTime;
  sim.modeTime += dt;

  // Dominance pushes the active battle anchor left (Pain leading) or right (Naruto leading)
  const diff = (health.narutoHp - health.painHp) / 100; // -1..+1
  const biasX = clamp(diff * 26, -24, 24);
  const narutoAnchor = NARUTO_BASE_X + biasX;
  const painAnchor = PAIN_BASE_X + biasX * 0.75;

  switch (sim.mode) {
    case "exchange": {
      if (health.outcome === "naruto-wins") {
        triggerFinalBlow(sim, "naruto-wins");
        return;
      }
      if (health.outcome === "pain-wins") {
        triggerFinalBlow(sim, "pain-wins");
        return;
      }
      if (sim.modeTime >= sim.modeDur) {
        sim.modeTime -= sim.modeDur;
        sim.exchangeCycle = (sim.exchangeCycle + 1) % 3;
      }
      const u = clamp(sim.modeTime / sim.modeDur, 0, 1);
      const prevU = clamp(prevT / sim.modeDur, 0, 1);
      const dominant = health.dominant;

      if (u < 0.34) {
        // Bobbing shinobi footwork
        const bob = Math.sin(u * Math.PI * 6);
        sim.narutoX = lerp(sim.narutoX, narutoAnchor + bob * 3, 0.18);
        sim.painX = lerp(sim.painX, painAnchor - bob * 2.5, 0.18);
        sim.narutoY = GROUND_Y;
        sim.painY = GROUND_Y - 2 - Math.abs(Math.sin(sim.elapsed * 2.6)) * 3;
        sim.narutoPose = bob > 0 ? "idle0" : "idle1";
        sim.painPose = bob < 0 ? "idle0" : "idle1";
        sim.rasenganCharge = 0;
      } else if (u < 0.52) {
        // Dashing approach
        const a = (u - 0.34) / 0.18;
        if (dominant === "naruto") {
          sim.narutoX = lerp(narutoAnchor, painAnchor - 36, a);
          sim.painX = lerp(painAnchor, painAnchor + 4, a);
          sim.narutoPose = "dash";
          sim.painPose = "idle1";
          sim.rasenganCharge = sim.exchangeCycle === 1 ? a * 0.65 : 0;
          if (Math.floor(prevU * 40) !== Math.floor(u * 40)) {
            sim.afterimages.push({ side: "naruto", x: sim.narutoX - 5, y: sim.narutoY, pose: "dash", alpha: 0.45 });
          }
          if (prevU < 0.36 && u >= 0.36) spawnDust(sim, sim.narutoX, GROUND_Y, -1, 5);
        } else {
          sim.painX = lerp(painAnchor, narutoAnchor + 38, a);
          sim.narutoX = lerp(narutoAnchor, narutoAnchor - 4, a);
          sim.painPose = "advance";
          sim.narutoPose = "idle1";
          sim.painY = GROUND_Y - 4;
          sim.rasenganCharge = 0;
          if (Math.floor(prevU * 40) !== Math.floor(u * 40)) {
            sim.afterimages.push({ side: "pain", x: sim.painX + 5, y: sim.painY, pose: "advance", alpha: 0.42 });
          }
          if (prevU < 0.38 && u >= 0.38 && sim.exchangeCycle === 1) {
            sim.projectiles.push({
              kind: "rod",
              x: sim.painX - 16,
              y: GROUND_Y - 22,
              vx: -175,
              vy: 0,
              life: 0,
              maxLife: 0.45,
            });
          }
        }
      } else if (u < 0.72) {
        // Clash impact moment!
        if (prevU < 0.52 && u >= 0.52) {
          if (dominant === "naruto") {
            sim.painFlash = 0.85;
            sim.shakeMag = 2.4;
            sim.clashX = sim.painX - 12;
            sim.clashY = GROUND_Y - 22;
            sim.clashTimer = 0.18;
            spawnSparks(sim, sim.clashX, sim.clashY, sim.exchangeCycle === 1 ? ["#55d8ff", "#ffffff", "#ffd23f"] : ["#ffd23f", "#ff9c38", "#ffffff"], 9, 68);
          } else {
            sim.narutoFlash = 0.85;
            sim.shakeMag = 2.6;
            sim.clashX = sim.narutoX + 12;
            sim.clashY = GROUND_Y - 22;
            sim.clashTimer = 0.18;
            sim.shockwaveX = sim.painX - 10;
            sim.shockwaveY = GROUND_Y - 22;
            sim.shockwaveProgress = 0.05;
            sim.shockwaveColor = "purple";
            spawnSparks(sim, sim.clashX, sim.clashY, ["#c9a6ff", "#8c56d8", "#ffffff"], 9, 66);
          }
        }
        if (dominant === "naruto") {
          sim.narutoX = painAnchor - 32;
          sim.narutoPose = "strike";
          sim.painPose = u < 0.65 ? "hurt" : "idle1";
          sim.painX = painAnchor + Math.sin((u - 0.52) * Math.PI * 3) * 8;
          sim.rasenganCharge = sim.exchangeCycle === 1 && u < 0.58 ? 0.7 : 0;
        } else {
          sim.painX = narutoAnchor + 36;
          sim.painPose = "attack";
          sim.narutoPose = u < 0.66 ? "hurt" : "dash";
          sim.narutoX = narutoAnchor - Math.sin((u - 0.52) * Math.PI * 3) * 10;
          sim.rasenganCharge = 0;
        }
      } else if (u < 0.88) {
        // Vault / recoil back to spacing
        const r = (u - 0.72) / 0.16;
        const arc = Math.sin(r * Math.PI) * 11;
        sim.narutoX = lerp(dominant === "naruto" ? painAnchor - 32 : narutoAnchor - 8, narutoAnchor, r);
        sim.painX = lerp(dominant === "naruto" ? painAnchor + 6 : narutoAnchor + 36, painAnchor, r);
        sim.narutoY = GROUND_Y - (dominant === "naruto" ? arc : arc * 0.4);
        sim.painY = GROUND_Y - (dominant === "pain" ? arc * 0.8 : 4);
        sim.narutoPose = "idle1";
        sim.painPose = "idle0";
        sim.rasenganCharge = 0;
        if (prevU < 0.86 && u >= 0.86) {
          spawnDust(sim, sim.narutoX, GROUND_Y, 1, 4);
        }
      } else {
        sim.narutoX = narutoAnchor;
        sim.painX = painAnchor;
        sim.narutoY = GROUND_Y;
        sim.painY = GROUND_Y - 2;
        sim.narutoPose = "idle0";
        sim.painPose = "idle0";
        sim.rasenganCharge = 0;
      }
      sim.rasenganX = sim.narutoX + 15;
      sim.rasenganY = sim.narutoY - 20;
      break;
    }

    case "naruto-special": {
      const t = sim.modeTime;
      const startX = clamp(narutoAnchor - 10, 56, 120);
      const targetX = clamp(painAnchor, 185, 238);
      if (t < 0.30) {
        // Charge Rasengan!
        const c = t / 0.30;
        sim.narutoX = startX;
        sim.narutoY = GROUND_Y;
        sim.painX = targetX;
        sim.painY = GROUND_Y - 2;
        sim.narutoPose = "dash";
        sim.painPose = "idle1";
        sim.rasenganCharge = 0.25 + c * 0.85;
        sim.rasenganX = sim.narutoX + 13;
        sim.rasenganY = sim.narutoY - 19;
        if (Math.floor(prevT * 30) !== Math.floor(t * 30)) {
          spawnSparks(sim, sim.rasenganX, sim.rasenganY, ["#55d8ff", "#ffffff"], 3, 28);
        }
      } else if (t < 0.50) {
        // Supersonic dash!
        const d = (t - 0.30) / 0.20;
        sim.narutoX = lerp(startX, targetX - 24, d);
        sim.narutoY = GROUND_Y - Math.sin(d * Math.PI) * 6;
        sim.painX = targetX;
        sim.narutoPose = "dash";
        sim.painPose = "idle1";
        sim.rasenganCharge = 1.05;
        sim.rasenganX = sim.narutoX + 16;
        sim.rasenganY = sim.narutoY - 20;
        if (Math.floor(prevT * 45) !== Math.floor(t * 45)) {
          sim.afterimages.push({ side: "naruto", x: sim.narutoX - 8, y: sim.narutoY, pose: "dash", alpha: 0.65 });
        }
      } else if (t < 0.78) {
        // IMPACT + HITSTOP!
        if (prevT < 0.50 && t >= 0.50) {
          sim.hitstop = 0.08;
          sim.shakeMag = 5.5;
          sim.painFlash = 1.0;
          sim.clashX = targetX - 8;
          sim.clashY = GROUND_Y - 22;
          sim.clashTimer = 0.28;
          sim.shockwaveX = targetX - 8;
          sim.shockwaveY = GROUND_Y - 22;
          sim.shockwaveProgress = 0.03;
          sim.shockwaveColor = "cyan";
          spawnSparks(sim, sim.clashX, sim.clashY, ["#55d8ff", "#b8f5ff", "#ffffff", "#ffe866"], 20, 115);
          spawnDust(sim, targetX, GROUND_Y, 1, 8);
        }
        const k = (t - 0.50) / 0.28;
        sim.narutoX = targetX - 24;
        sim.narutoY = GROUND_Y;
        sim.narutoPose = "strike";
        sim.painPose = "hurt";
        sim.painX = clamp(targetX + k * 28, 175, 258);
        sim.painY = GROUND_Y - Math.sin(k * Math.PI) * 8;
        sim.rasenganCharge = Math.max(0, 1.0 - k * 1.4);
        sim.rasenganX = sim.narutoX + 18;
        sim.rasenganY = sim.narutoY - 20;
      } else {
        // Clean landing recoil back into battle stance
        const r = clamp((t - 0.78) / (sim.modeDur - 0.78), 0, 1);
        sim.narutoX = lerp(targetX - 24, narutoAnchor, r);
        sim.narutoY = GROUND_Y - Math.sin(r * Math.PI) * 12;
        sim.painX = lerp(clamp(targetX + 28, 175, 258), painAnchor, r);
        sim.painY = GROUND_Y - 2;
        sim.narutoPose = r < 0.75 ? "idle1" : "idle0";
        sim.painPose = r < 0.45 ? "hurt" : "idle1";
        sim.rasenganCharge = 0;
      }
      if (sim.modeTime >= sim.modeDur) {
        if (health.outcome !== "ongoing") {
          triggerFinalBlow(sim, health.outcome);
        } else {
          sim.mode = "exchange";
          sim.modeTime = 0;
          sim.modeDur = 2.6;
        }
      }
      break;
    }

    case "pain-counter": {
      const u = clamp(sim.modeTime / sim.modeDur, 0, 1);
      if (prevT < 0.14 && sim.modeTime >= 0.14) {
        sim.shakeMag = 4.2;
        sim.narutoFlash = 0.9;
        sim.clashX = sim.narutoX + 10;
        sim.clashY = GROUND_Y - 22;
        sim.clashTimer = 0.24;
        spawnSparks(sim, sim.clashX, sim.clashY, ["#c9a6ff", "#8c56d8", "#ffffff"], 14, 92);
        spawnDust(sim, sim.narutoX, GROUND_Y, -1, 7);
      }
      if (u < 0.55) {
        sim.painPose = "attack";
        sim.narutoPose = "hurt";
        sim.narutoX = lerp(narutoAnchor, Math.max(46, narutoAnchor - 26), u / 0.55);
        sim.painX = painAnchor - 8;
        sim.painY = GROUND_Y - 6;
      } else {
        const r = (u - 0.55) / 0.45;
        sim.painPose = "idle0";
        sim.narutoPose = "idle1";
        sim.narutoX = lerp(Math.max(46, narutoAnchor - 26), narutoAnchor, r);
        sim.painX = lerp(painAnchor - 8, painAnchor, r);
        sim.painY = GROUND_Y - 2;
      }
      sim.narutoY = GROUND_Y;
      if (sim.modeTime >= sim.modeDur) {
        sim.mode = health.outcome !== "ongoing" ? (health.outcome === "naruto-wins" ? "naruto-finale" : "pain-finale") : "exchange";
        sim.modeTime = 0;
        sim.modeDur = sim.mode === "exchange" ? 2.6 : 1.9;
      }
      break;
    }

    case "naruto-finale": {
      const t = sim.modeTime;
      if (t < 0.45) {
        // Gather Rasenshuriken
        const c = t / 0.45;
        sim.narutoX = 76;
        sim.narutoY = GROUND_Y;
        sim.painX = 222;
        sim.painY = GROUND_Y - 4;
        sim.narutoPose = "dash";
        sim.painPose = "idle1";
        sim.rasenganCharge = 0.5 + c * 0.9;
        sim.rasenganX = sim.narutoX + 4;
        sim.rasenganY = sim.narutoY - 36;
        if (Math.floor(prevT * 28) !== Math.floor(t * 28)) {
          spawnSparks(sim, sim.rasenganX, sim.rasenganY, ["#55d8ff", "#ffffff", "#ffe866"], 4, 48);
        }
      } else if (t < 0.78) {
        // Throw spinning Rasenshuriken across screen!
        if (prevT < 0.45 && t >= 0.45) {
          sim.rasenganCharge = 0;
          sim.projectiles.push({
            kind: "rasenshuriken",
            x: 92,
            y: GROUND_Y - 26,
            vx: 380,
            vy: 6,
            life: 0,
            maxLife: 0.42,
          });
        }
        sim.narutoPose = "strike";
        sim.painPose = "idle1";
        sim.narutoX = 86;
      } else if (t < 1.35) {
        // VORTEX BLAST!
        if (prevT < 0.78 && t >= 0.78) {
          sim.projectiles = [];
          sim.hitstop = 0.1;
          sim.shakeMag = 7.5;
          sim.painFlash = 1.0;
          sim.koFlash = 1.0;
          sim.clashX = 220;
          sim.clashY = GROUND_Y - 24;
          sim.clashTimer = 0.55;
          sim.shockwaveX = 220;
          sim.shockwaveY = GROUND_Y - 24;
          sim.shockwaveProgress = 0.02;
          sim.shockwaveColor = "cyan";
          spawnSparks(sim, 220, GROUND_Y - 24, ["#55d8ff", "#b8f5ff", "#ffffff", "#ffe866"], 28, 145);
          spawnDust(sim, 222, GROUND_Y, 1, 10);
        }
        const k = (t - 0.78) / 0.57;
        sim.narutoPose = "strike";
        sim.painPose = k < 0.65 ? "hurt" : "down";
        sim.painX = clamp(220 + k * 14, 220, 240);
        sim.painY = k < 0.65 ? GROUND_Y - Math.sin(k * Math.PI) * 12 : GROUND_Y;
      } else {
        sim.narutoX = lerp(sim.narutoX, 132, 0.12);
        sim.narutoY = GROUND_Y;
        sim.narutoPose = "victory";
        sim.painPose = "down";
        sim.painX = 232;
        sim.painY = GROUND_Y;
      }
      if (sim.modeTime >= sim.modeDur) {
        sim.mode = "naruto-victory-loop";
        sim.modeTime = 0;
        sim.modeDur = 4.0;
      }
      break;
    }

    case "pain-finale": {
      const t = sim.modeTime;
      if (t < 0.48) {
        // Pain rises above battlefield
        const r = t / 0.48;
        sim.painX = lerp(sim.painX, 178, 0.15);
        sim.painY = lerp(GROUND_Y, GROUND_Y - 26, r);
        sim.painPose = "victory";
        sim.narutoPose = "idle1";
        sim.narutoX = 86;
        sim.narutoY = GROUND_Y;
        if (Math.floor(prevT * 24) !== Math.floor(t * 24)) {
          spawnSparks(sim, sim.painX, sim.painY - 24, ["#c9a6ff", "#8c56d8", "#ffffff"], 3, 42);
        }
      } else if (t < 1.32) {
        // SHINRA TENSEI ALMIGHTY PUSH!
        if (prevT < 0.48 && t >= 0.48) {
          sim.hitstop = 0.09;
          sim.shakeMag = 7.5;
          sim.narutoFlash = 1.0;
          sim.koFlash = 1.0;
          sim.clashX = 90;
          sim.clashY = GROUND_Y - 20;
          sim.clashTimer = 0.48;
          sim.shockwaveX = sim.painX;
          sim.shockwaveY = sim.painY - 22;
          sim.shockwaveProgress = 0.02;
          sim.shockwaveColor = "purple";
          spawnSparks(sim, 92, GROUND_Y - 18, ["#c9a6ff", "#8c56d8", "#ffffff", "#ff7a1a"], 26, 138);
          spawnDust(sim, 76, GROUND_Y, -1, 10);
        }
        const k = (t - 0.48) / 0.84;
        sim.painPose = "victory";
        sim.narutoPose = k < 0.65 ? "hurt" : "down";
        sim.narutoX = clamp(86 - k * 22, 54, 86);
        sim.narutoY = k < 0.65 ? GROUND_Y - Math.sin(k * Math.PI) * 14 : GROUND_Y;
      } else {
        sim.painX = 172;
        sim.painY = GROUND_Y - 20;
        sim.painPose = "victory";
        sim.narutoPose = "down";
        sim.narutoX = 66;
        sim.narutoY = GROUND_Y;
      }
      if (sim.modeTime >= sim.modeDur) {
        sim.mode = "pain-victory-loop";
        sim.modeTime = 0;
        sim.modeDur = 4.0;
      }
      break;
    }

    case "naruto-victory-loop": {
      if (health.outcome !== "naruto-wins") {
        sim.mode = health.outcome === "pain-wins" ? "pain-victory-loop" : "exchange";
        sim.modeTime = 0;
        sim.koText = health.outcome === "pain-wins" ? "PAIN WINS" : "";
        return;
      }
      sim.narutoX = lerp(sim.narutoX, 132, 0.1);
      sim.narutoY = GROUND_Y;
      sim.narutoPose = "victory";
      sim.painPose = "down";
      sim.painX = 232;
      sim.painY = GROUND_Y;
      sim.koText = "NARUTO WINS!";
      if (Math.floor(prevT * 6) !== Math.floor(sim.modeTime * 6)) {
        sim.particles.push({
          x: 20 + ((sim.elapsed * 97) % 260),
          y: GROUND_Y - 2,
          vx: (((sim.elapsed * 31) % 10) - 5) * 1.4,
          vy: -(16 + ((sim.elapsed * 13) % 12)),
          size: 2,
          color: Math.floor(sim.elapsed * 10) % 2 === 0 ? "#ffe866" : "#55d8ff",
          life: 0,
          maxLife: 1.6,
          gravity: -4,
        });
      }
      break;
    }

    case "pain-victory-loop": {
      if (health.outcome !== "pain-wins") {
        sim.mode = health.outcome === "naruto-wins" ? "naruto-victory-loop" : "exchange";
        sim.modeTime = 0;
        sim.koText = health.outcome === "naruto-wins" ? "NARUTO WINS!" : "";
        return;
      }
      sim.painX = 172;
      sim.painY = GROUND_Y - 19 - Math.sin(sim.elapsed * 2.2) * 3;
      sim.painPose = "victory";
      sim.narutoX = 66;
      sim.narutoY = GROUND_Y;
      sim.narutoPose = "down";
      sim.koText = "PAIN WINS";
      break;
    }
  }
}

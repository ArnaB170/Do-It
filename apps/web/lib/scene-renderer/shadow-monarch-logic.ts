/**
 * Pure simulation and dungeon-raid choreography for the 16-bit "Shadow Monarch" theme.
 * Zero framework dependencies so web Canvas, Vitest, and native Android mirror the exact same rules.
 */
import type { Derived } from "@do-it/scene-core";

export type MonarchTier = "dormant" | "raid" | "complete" | "overdue";
export type MonarchRank = "E" | "C" | "B" | "A" | "S" | "MONARCH";

export type MonarchPose =
  | "hoodie0"
  | "hoodie1"
  | "sovereign0"
  | "sovereign1"
  | "dash"
  | "slash"
  | "arise"
  | "hold";

export type GeneralKind = "knight" | "tank" | "mage" | "assassin" | "wyvern";

export interface MonarchStatus {
  tier: MonarchTier;
  rank: MonarchRank;
  /** 0..5 unlocked shadow generals */
  unlockedGenerals: number;
  /** Extra Sovereign upgrade level for steps 6+ */
  sovereignTier: number;
  /** True when behind pace (< -0.15), near deadline (>= 0.85), or overdue */
  redGate: boolean;
  progress: number;
  timeUsed: number;
  pace: number;
  doneCount: number;
  total: number;
}

export interface ShadowParticle {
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

export interface ShadowPopup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ShadowAfterimage {
  x: number;
  y: number;
  pose: MonarchPose;
  alpha: number;
}

export interface ShadowProjectile {
  kind: "crescent" | "arcane" | "wyvern-flame";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface StatueShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  crystal: boolean;
  life: number;
  maxLife: number;
}

export interface FloorRipple {
  x: number;
  y: number;
  progress: number; // 0..1
  color: string;
}

export interface MonarchSimState {
  elapsed: number;
  raidCycle: number;
  monarchX: number;
  monarchY: number;
  monarchPose: MonarchPose;
  monarchFlipX: boolean;

  // Live skirmish enemy sentinel state
  enemyX: number;
  enemyHurtTimer: number;
  enemyRespawnTimer: number;
  assassinBlinkTimer: number;
  assassinStrikeX: number;
  tankPulseTimer: number;
  knightSlashTimer: number;
  mageCastTimer: number;
  wyvernX: number;
  wyvernY: number;
  wyvernBreathTimer: number;

  // 2.4s 3-beat "A R I S E" extraction cutscene timers
  ariseTimer: number; // counts down 2.40 -> 0.00
  ariseTargetGeneral: GeneralKind;
  hitStopTimer: number;
  invertFlashTimer: number;
  crossSlashTimer: number;
  pillarX: number;
  pillarTimer: number;
  poolRadius: number;

  // 100% Boss Statue Shatter & Royal Kneel finale
  finaleTimer: number; // counts down 2.50 -> 0.00
  statueShattered: boolean;
  statueCrackProgress: number;
  gateShattered: boolean;

  // Lock-screen wake flare & floor ripples
  wakeFlareTimer: number;
  shakeMag: number;
  flashAlpha: number;
  progressVis: number;

  particles: ShadowParticle[];
  popups: ShadowPopup[];
  afterimages: ShadowAfterimage[];
  projectiles: ShadowProjectile[];
  shards: StatueShard[];
  ripples: FloorRipple[];
}

export const MONARCH_W = 300;
export const MONARCH_H = 200;
export const MONARCH_GROUND_Y = 166;
export const MONARCH_GATE_X = 44;
export const MONARCH_STATUE_X = 244;

export const GENERAL_ORDER: readonly GeneralKind[] = [
  "knight",
  "tank",
  "mage",
  "assassin",
  "wyvern",
];

const GENERAL_NAMES: Record<GeneralKind, string> = {
  knight: "BLADE KNIGHT",
  tank: "IRON VANGUARD",
  mage: "HIGH MAGE",
  assassin: "ASSASSIN",
  wyvern: "SKY WYVERN",
};

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function rankForCount(unlockedGenerals: number, finale: boolean): MonarchRank {
  if (finale || unlockedGenerals >= 5) return "MONARCH";
  switch (unlockedGenerals) {
    case 0:
      return "E";
    case 1:
      return "C";
    case 2:
      return "B";
    case 3:
      return "A";
    default:
      return "S";
  }
}

/** Maps task progress, step count, and pace into Shadow Monarch army count, rank, and Red Gate urgency. */
export function computeMonarchStatus(
  d: Pick<Derived, "progress" | "timeUsed" | "pace" | "finale" | "doneCount" | "total">,
): MonarchStatus {
  const progress = clamp01(d.progress);
  const timeUsed = clamp01(d.timeUsed);
  const pace = Number.isFinite(d.pace) ? d.pace : progress - timeUsed;
  const doneCount = Math.max(0, Math.floor(d.doneCount || 0));
  const total = Math.max(0, Math.floor(d.total || 0));

  if (d.finale) {
    return {
      tier: "complete",
      rank: "MONARCH",
      unlockedGenerals: 5,
      sovereignTier: Math.max(0, doneCount - 5),
      redGate: false,
      progress: 1,
      timeUsed,
      pace,
      doneCount,
      total,
    };
  }

  let unlockedGenerals = 0;
  let sovereignTier = 0;
  if (doneCount > 0 || progress > 0) {
    if (total >= 5) {
      unlockedGenerals = Math.min(5, doneCount > 0 ? doneCount : Math.ceil(progress * 5));
      sovereignTier = Math.max(0, doneCount - 5);
    } else if (total > 0) {
      unlockedGenerals = Math.min(5, Math.max(1, Math.round(progress * 5)));
    } else {
      unlockedGenerals = Math.min(5, Math.max(1, Math.round(progress * 5)));
    }
  }

  const overdue = timeUsed >= 1;
  const redGate = overdue || pace < -0.15 || timeUsed >= 0.85;
  const tier: MonarchTier = overdue
    ? "overdue"
    : unlockedGenerals === 0 && progress <= 0
      ? "dormant"
      : "raid";

  return {
    tier,
    rank: rankForCount(unlockedGenerals, false),
    unlockedGenerals,
    sovereignTier,
    redGate,
    progress,
    timeUsed,
    pace,
    doneCount,
    total,
  };
}

/** Concise status callout for accessibility labels / compact HUD tooltip. */
export function monarchSystemMessage(status: Pick<MonarchStatus, "tier" | "unlockedGenerals" | "redGate">): string {
  if (status.tier === "complete") return "[SYSTEM] QUEST CLEAR - LEVEL UP!";
  if (status.redGate) return "[! PENALTY ZONE !]";
  if (status.tier === "dormant") return "[SYSTEM] DUNGEON GATE OPEN";
  return `SHADOWS: ${status.unlockedGenerals}/5`;
}

export function createMonarchSim(status: MonarchStatus): MonarchSimState {
  const complete = status.tier === "complete";
  return {
    elapsed: 0,
    raidCycle: 0,
    monarchX: complete ? 150 : status.tier === "dormant" ? 96 : 112,
    monarchY: MONARCH_GROUND_Y,
    monarchPose: complete
      ? "sovereign0"
      : status.tier === "overdue"
        ? "hold"
        : status.tier === "dormant"
          ? "hoodie0"
          : status.unlockedGenerals >= 5
            ? "sovereign0"
            : "sovereign0",
    monarchFlipX: false,
    enemyX: 236,
    enemyHurtTimer: 0,
    enemyRespawnTimer: 0,
    assassinBlinkTimer: 0,
    assassinStrikeX: 222,
    tankPulseTimer: 0,
    knightSlashTimer: 0,
    mageCastTimer: 0,
    wyvernX: 120,
    wyvernY: 68,
    wyvernBreathTimer: 0,
    ariseTimer: 0,
    ariseTargetGeneral: GENERAL_ORDER[Math.max(0, Math.min(4, status.unlockedGenerals - 1))],
    hitStopTimer: 0,
    invertFlashTimer: 0,
    crossSlashTimer: 0,
    pillarX: 192,
    pillarTimer: 0,
    poolRadius: 0,
    finaleTimer: 0,
    statueShattered: complete,
    statueCrackProgress: complete ? 1 : 0,
    gateShattered: complete,
    wakeFlareTimer: 0.5,
    shakeMag: 0,
    flashAlpha: 0,
    progressVis: status.progress,
    particles: [],
    popups: [],
    afterimages: [],
    projectiles: [],
    shards: [],
    ripples: [],
  };
}

function spawnBurst(
  sim: MonarchSimState,
  x: number,
  y: number,
  colors: readonly string[],
  count: number,
  speed: number,
  gravity = 70,
) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + ((sim.elapsed * 11 + i) % 1) * 0.35;
    const spd = speed * (0.45 + (((i * 19 + 7) % 10) / 10) * 0.85);
    sim.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 18,
      size: i % 3 === 0 ? 3 : 2,
      color: colors[i % colors.length],
      life: 0,
      maxLife: 0.4 + (i % 4) * 0.12,
      gravity,
    });
  }
}

/** Triggers a 0.5s Sovereign Wake Eye-Flare and upward aura pulse across the army. */
export function triggerMonarchWake(sim: MonarchSimState): void {
  sim.wakeFlareTimer = 0.5;
  sim.ripples.push({ x: sim.monarchX, y: MONARCH_GROUND_Y, progress: 0.02, color: "#3df2ff" });
  if (sim.ripples.length > 4) sim.ripples.shift();
}

/** Spawns a shadow ripple ring on the obsidian floor at the given scene coordinates. */
export function triggerMonarchFloorRipple(sim: MonarchSimState, x: number, y: number): void {
  const rx = Math.max(16, Math.min(MONARCH_W - 16, Math.round(x)));
  const ry = Math.max(MONARCH_GROUND_Y, Math.min(MONARCH_H - 8, Math.round(y)));
  sim.ripples.push({ x: rx, y: ry, progress: 0.02, color: "#9d4edd" });
  if (sim.ripples.length > 4) sim.ripples.shift();
}

/**
 * Triggers the 2.4-second 3-beat "A R I S E" extraction cutscene whenever a step is completed:
 * - Beat 1 (0.00–0.38s elapsed / ariseTimer 2.40–2.02): 4-ghost dash + giant X slash + 4-frame hit-stop + flash.
 * - Beat 2 (0.38–1.15s elapsed / ariseTimer 2.02–1.25): Dim cavern + expanding Shadow Pool + [!] SHADOW EXTRACTION + ARISE slam.
 * - Beat 3 (1.15–2.40s elapsed / ariseTimer 1.25–0.00): Lightning pillar erupts + general rises + +1 SHADOW / RANK UP! popup.
 */
export function triggerMonarchArise(
  sim: MonarchSimState,
  prevStatus: MonarchStatus,
  nextStatus: MonarchStatus,
): void {
  if (nextStatus.tier === "complete") {
    triggerMonarchFinale(sim);
    return;
  }

  const idx = Math.max(0, Math.min(4, nextStatus.unlockedGenerals - 1));
  const general = GENERAL_ORDER[idx];
  const newlySummoned = nextStatus.unlockedGenerals > prevStatus.unlockedGenerals;
  const rankedUp = nextStatus.rank !== prevStatus.rank;

  sim.ariseTimer = 2.4;
  sim.ariseTargetGeneral = general;
  sim.hitStopTimer = 0.066; // ~4 frames at 60fps
  sim.invertFlashTimer = 0.08;
  sim.crossSlashTimer = 0.42;
  sim.pillarX = Math.round(Math.max(166, Math.min(226, sim.enemyX - 8)));
  sim.pillarTimer = 0;
  sim.poolRadius = 8;
  sim.enemyHurtTimer = 0.55;
  sim.shakeMag = 5.4;
  sim.flashAlpha = 0.55;

  const startX = sim.monarchX;
  const strikeX = Math.max(118, sim.pillarX - 34);
  for (let i = 0; i < 4; i++) {
    const f = i / 4;
    sim.afterimages.push({
      x: Math.round(startX + (strikeX - startX) * f),
      y: MONARCH_GROUND_Y,
      pose: i % 2 === 0 ? "dash" : "slash",
      alpha: 0.72 - i * 0.14,
    });
  }
  sim.monarchX = strikeX;
  sim.monarchPose = "slash";
  sim.ripples.push({ x: sim.pillarX, y: MONARCH_GROUND_Y, progress: 0.02, color: "#3df2ff" });
  if (sim.ripples.length > 4) sim.ripples.shift();

  const label = newlySummoned
    ? rankedUp
      ? `+1 SHADOW - RANK ${nextStatus.rank}!`
      : `+1 ${GENERAL_NAMES[general]}!`
    : `SOVEREIGN +${Math.max(1, nextStatus.sovereignTier)}!`;
  sim.popups.push({
    text: label,
    x: Math.max(70, Math.min(MONARCH_W - 70, sim.pillarX - 24)),
    y: MONARCH_GROUND_Y - 70,
    color: "#3df2ff",
    life: 0,
    maxLife: 1.75,
  });

  // Dissolve hit sentinel into black shadow embers + cyan sparks
  spawnBurst(sim, sim.pillarX, MONARCH_GROUND_Y - 22, ["#080710", "#9d4edd", "#3df2ff", "#e0aaff"], 20, 92, 50);
}

/** Triggers the 2.5-second Boss Statue & Gate shatter finale, leading into the eternal royal kneel. */
export function triggerMonarchFinale(sim: MonarchSimState): void {
  sim.ariseTimer = 0;
  sim.finaleTimer = 2.5;
  sim.hitStopTimer = 0.07;
  sim.invertFlashTimer = 0.09;
  sim.crossSlashTimer = 0.65;
  sim.statueShattered = false;
  sim.gateShattered = false;
  sim.statueCrackProgress = 0.12;
  sim.shakeMag = 6.8;
  sim.flashAlpha = 0.85;
  sim.projectiles = [];
  sim.ripples.push({ x: MONARCH_STATUE_X, y: MONARCH_GROUND_Y, progress: 0.02, color: "#ffd24c" });

  sim.popups.push({
    text: "RANK UP: MONARCH!",
    x: MONARCH_W / 2,
    y: 92,
    color: "#ffd24c",
    life: 0,
    maxLife: 2.2,
  });

  spawnBurst(sim, MONARCH_STATUE_X, MONARCH_GROUND_Y - 52, ["#3df2ff", "#c77dff", "#ffd24c", "#ffffff"], 26, 124, 60);
}

function shatterStatueAndGate(sim: MonarchSimState) {
  if (sim.statueShattered) return;
  sim.statueShattered = true;
  sim.gateShattered = true;
  sim.shakeMag = 7.6;
  sim.flashAlpha = 0.92;
  sim.ripples.push({ x: MONARCH_STATUE_X, y: MONARCH_GROUND_Y, progress: 0.02, color: "#ffd24c" });

  const stoneColors = ["#292e4a", "#444b6e", "#5b6487", "#181a33"];
  const crystalColors = ["#3df2ff", "#9d4edd", "#e0aaff", "#ffd24c"];
  for (let i = 0; i < 48; i++) {
    const isGateShard = i >= 38;
    const baseX = isGateShard ? MONARCH_GATE_X : MONARCH_STATUE_X;
    const crystal = isGateShard || i % 3 === 0;
    const ox = ((i * 17) % 44) - 22;
    const oy = (i * 29) % 80;
    const angle = -Math.PI * 0.12 - ((i * 13) % 24) * 0.035;
    const spd = 44 + ((i * 23) % 98);
    sim.shards.push({
      x: baseX + ox,
      y: MONARCH_GROUND_Y - 12 - oy,
      vx: Math.cos(angle) * spd * (isGateShard ? 0.95 : ox >= 0 ? 0.95 : -0.9),
      vy: -Math.abs(Math.sin(angle) * spd) - 22,
      size: crystal ? 3 : 3 + (i % 3),
      color: crystal ? crystalColors[i % crystalColors.length] : stoneColors[i % stoneColors.length],
      crystal,
      life: 0,
      maxLife: 1.35 + (i % 5) * 0.2,
    });
  }
}

/** Advances the Shadow Monarch dungeon raid simulation by `dt` seconds. */
export function stepMonarchSim(sim: MonarchSimState, status: MonarchStatus, rawDt: number): void {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  sim.elapsed += dt;
  sim.progressVis += (status.progress - sim.progressVis) * (1 - Math.exp(-dt * 10));

  if (sim.invertFlashTimer > 0) sim.invertFlashTimer = Math.max(0, sim.invertFlashTimer - dt);
  if (sim.wakeFlareTimer > 0) sim.wakeFlareTimer = Math.max(0, sim.wakeFlareTimer - dt);
  if (sim.hitStopTimer > 0) {
    sim.hitStopTimer = Math.max(0, sim.hitStopTimer - dt);
    return;
  }

  sim.shakeMag = Math.max(0, sim.shakeMag - dt * 15);
  sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 2.3);
  sim.crossSlashTimer = Math.max(0, sim.crossSlashTimer - dt);
  sim.enemyHurtTimer = Math.max(0, sim.enemyHurtTimer - dt);
  sim.assassinBlinkTimer = Math.max(0, sim.assassinBlinkTimer - dt);
  sim.tankPulseTimer = Math.max(0, sim.tankPulseTimer - dt);
  sim.knightSlashTimer = Math.max(0, sim.knightSlashTimer - dt);
  sim.mageCastTimer = Math.max(0, sim.mageCastTimer - dt);
  sim.wyvernBreathTimer = Math.max(0, sim.wyvernBreathTimer - dt);

  for (let i = sim.ripples.length - 1; i >= 0; i--) {
    sim.ripples[i].progress += dt * 1.65;
    if (sim.ripples[i].progress >= 1) sim.ripples.splice(i, 1);
  }

  for (let i = sim.afterimages.length - 1; i >= 0; i--) {
    sim.afterimages[i].alpha -= dt * 2.1;
    if (sim.afterimages[i].alpha <= 0) sim.afterimages.splice(i, 1);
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
    pop.y -= 14 * dt;
    pop.life += dt;
    if (pop.life >= pop.maxLife) sim.popups.splice(i, 1);
  }

  for (let i = sim.shards.length - 1; i >= 0; i--) {
    const sh = sim.shards[i];
    sh.vy += (sh.crystal ? 36 : 148) * dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    if (sh.y > MONARCH_GROUND_Y && sh.vy > 0) {
      sh.y = MONARCH_GROUND_Y;
      sh.vy *= -0.3;
      sh.vx *= 0.72;
    }
    sh.life += dt;
    if (sh.life >= sh.maxLife) sim.shards.splice(i, 1);
  }

  // Smooth wyvern upper-cavern patrol
  sim.wyvernX = Math.round(138 + Math.sin(sim.elapsed * 0.9) * 38);
  sim.wyvernY = Math.round(70 + Math.cos(sim.elapsed * 1.7) * 6);

  // 1. 100% Boss Statue & Gate Shatter + Eternal Royal Kneel Loop
  if (status.tier === "complete") {
    if (sim.finaleTimer > 0) {
      const prev = sim.finaleTimer;
      sim.finaleTimer = Math.max(0, sim.finaleTimer - dt);
      sim.statueCrackProgress = Math.min(1, Math.max(0, (2.5 - sim.finaleTimer) / 1.15));
      sim.monarchPose = sim.finaleTimer > 1.35 ? "arise" : "sovereign0";
      sim.monarchX += (150 - sim.monarchX) * Math.min(1, dt * 8);

      if (prev > 1.35 && sim.finaleTimer <= 1.35) {
        shatterStatueAndGate(sim);
      }
    } else {
      sim.statueShattered = true;
      sim.gateShattered = true;
      sim.statueCrackProgress = 1;
      sim.monarchX += (150 - sim.monarchX) * Math.min(1, dt * 6);
      sim.monarchPose = Math.sin(sim.elapsed * 2.2) >= 0 ? "sovereign0" : "sovereign1";
    }

    if (Math.floor((sim.elapsed - dt) * 7) !== Math.floor(sim.elapsed * 7)) {
      const px = 28 + ((sim.elapsed * 97) % 244);
      sim.particles.push({
        x: px,
        y: MONARCH_GROUND_Y - 2,
        vx: (((sim.elapsed * 31) % 10) - 5) * 1.2,
        vy: -(16 + ((sim.elapsed * 19) % 15)),
        size: 2,
        color:
          Math.floor(sim.elapsed * 9) % 3 === 0
            ? "#ffd24c"
            : Math.floor(sim.elapsed * 9) % 2 === 0
              ? "#3df2ff"
              : "#c77dff",
        life: 0,
        maxLife: 1.4,
        gravity: -4,
      });
    }
    return;
  }

  sim.statueShattered = false;
  sim.gateShattered = false;
  sim.statueCrackProgress = 0;

  // 2. 2.4s 3-beat "A R I S E" extraction cutscene
  if (sim.ariseTimer > 0) {
    const prev = sim.ariseTimer;
    sim.ariseTimer = Math.max(0, sim.ariseTimer - dt);

    if (sim.ariseTimer > 2.02) {
      // Beat 1 (0.00–0.38s): phantom dash + X cross-slash
      sim.monarchPose = "slash";
      sim.poolRadius = Math.min(20, sim.poolRadius + dt * 40);
    } else if (sim.ariseTimer > 1.25) {
      // Beat 2 (0.38–1.15s): dim dungeon + expanding Shadow Pool + ARISE slam
      if (prev > 2.02) {
        sim.shakeMag = Math.max(sim.shakeMag, 4.6);
      }
      sim.monarchPose = "arise";
      sim.poolRadius = Math.min(34, sim.poolRadius + dt * 28);
      if (Math.floor(prev * 12) !== Math.floor(sim.ariseTimer * 12)) {
        sim.particles.push({
          x: sim.pillarX - 24 + ((sim.elapsed * 83) % 48),
          y: MONARCH_GROUND_Y - 1,
          vx: 0,
          vy: -(30 + ((sim.elapsed * 29) % 22)),
          size: 2,
          color: Math.floor(sim.elapsed * 14) % 2 === 0 ? "#9d4edd" : "#3df2ff",
          life: 0,
          maxLife: 0.62,
          gravity: -14,
        });
      }
    } else {
      // Beat 3 (1.15–2.40s): floor-to-ceiling violet-cyan lightning pillar erupts
      if (prev > 1.25) {
        sim.pillarTimer = 1.25;
        sim.shakeMag = Math.max(sim.shakeMag, 5.0);
        sim.flashAlpha = Math.max(sim.flashAlpha, 0.55);
        spawnBurst(sim, sim.pillarX, MONARCH_GROUND_Y - 18, ["#3df2ff", "#c77dff", "#ffffff"], 18, 86, 52);
      }
      sim.monarchPose = "arise";
      sim.pillarTimer = Math.max(0, sim.pillarTimer - dt);
      sim.poolRadius = Math.max(0, sim.poolRadius - dt * 24);
    }
  } else {
    sim.pillarTimer = Math.max(0, sim.pillarTimer - dt);
    sim.poolRadius = Math.max(0, sim.poolRadius - dt * 32);
  }

  // 3. Dormant 0% state: lone E-Rank Hunter before Dungeon Gate
  if (status.tier === "dormant") {
    sim.monarchX += (94 - sim.monarchX) * Math.min(1, dt * 6);
    sim.monarchPose = Math.sin(sim.elapsed * 1.9) >= 0 ? "hoodie0" : "hoodie1";
    sim.projectiles = [];
    if (Math.floor((sim.elapsed - dt) * 4) !== Math.floor(sim.elapsed * 4)) {
      sim.particles.push({
        x: MONARCH_GATE_X - 12 + ((sim.elapsed * 41) % 24),
        y: MONARCH_GROUND_Y - 10 - ((sim.elapsed * 53) % 52),
        vx: 7 + ((sim.elapsed * 13) % 7),
        vy: -10,
        size: 2,
        color: status.redGate ? "#ff2e54" : "#3df2ff",
        life: 0,
        maxLife: 0.9,
        gravity: -4,
      });
    }
    return;
  }

  // 4. Overdue defensive hold vs Active 60fps Squad Raid
  if (status.tier === "overdue" && sim.ariseTimer <= 0) {
    sim.monarchX += (104 - sim.monarchX) * Math.min(1, dt * 5);
    sim.monarchPose = "hold";
    sim.raidCycle += dt * 2.0;
  } else if (sim.ariseTimer <= 0) {
    const prevCycle = sim.raidCycle;
    sim.raidCycle += dt * (2.6 + status.unlockedGenerals * 0.34);
    const targetX = status.unlockedGenerals >= 5 ? 112 : 114;
    sim.monarchX += (targetX - sim.monarchX) * Math.min(1, dt * 6);
    const beat = Math.sin(sim.raidCycle);
    sim.monarchPose = beat >= 0 ? "sovereign0" : "sovereign1";

    if (sim.enemyRespawnTimer > 0) {
      sim.enemyRespawnTimer = Math.max(0, sim.enemyRespawnTimer - dt);
      if (sim.enemyRespawnTimer === 0) sim.enemyX = 264;
    } else if (sim.enemyX > 218) {
      sim.enemyX = Math.max(218, sim.enemyX - dt * 16);
    }

    const prevTick = Math.floor(prevCycle * 1.4);
    const nextTick = Math.floor(sim.raidCycle * 1.4);
    if (prevTick !== nextTick && sim.enemyRespawnTimer <= 0) {
      const slot = Math.abs(nextTick) % 5;
      if (slot === 0 && status.unlockedGenerals >= 1) {
        sim.knightSlashTimer = 0.38;
        sim.projectiles.push({
          kind: "crescent",
          x: 158,
          y: MONARCH_GROUND_Y - 18,
          vx: 145,
          vy: 0,
          life: 0,
          maxLife: 0.72,
        });
      } else if (slot === 1 && status.unlockedGenerals >= 2) {
        sim.tankPulseTimer = 0.52;
        sim.ripples.push({ x: 184, y: MONARCH_GROUND_Y, progress: 0.05, color: "#3df2ff" });
        if (sim.ripples.length > 4) sim.ripples.shift();
        spawnBurst(sim, 184, MONARCH_GROUND_Y - 14, ["#3df2ff", "#9d4edd"], 6, 40, 38);
      } else if (slot === 2 && status.unlockedGenerals >= 3) {
        sim.mageCastTimer = 0.45;
        sim.projectiles.push(
          { kind: "arcane", x: 76, y: MONARCH_GROUND_Y - 40, vx: 162, vy: 12, life: 0, maxLife: 0.95 },
          { kind: "arcane", x: 72, y: MONARCH_GROUND_Y - 30, vx: 154, vy: 5, life: 0, maxLife: 0.95 },
        );
      } else if (slot === 3 && status.unlockedGenerals >= 4) {
        sim.assassinBlinkTimer = 0.42;
        sim.assassinStrikeX = Math.max(198, sim.enemyX - 10);
        sim.enemyHurtTimer = 0.28;
        sim.enemyX = Math.min(266, sim.enemyX + 7);
        spawnBurst(sim, sim.enemyX, MONARCH_GROUND_Y - 20, ["#3df2ff", "#e0aaff"], 8, 62, 48);
      } else if (slot === 4 && status.unlockedGenerals >= 5) {
        sim.wyvernBreathTimer = 0.52;
        sim.projectiles.push({
          kind: "wyvern-flame",
          x: sim.wyvernX + 14,
          y: sim.wyvernY + 4,
          vx: 112,
          vy: 102,
          life: 0,
          maxLife: 0.95,
        });
      }
    }
  }

  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const pr = sim.projectiles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life += dt;
    const hitEnemy =
      sim.enemyRespawnTimer <= 0 &&
      Math.abs(pr.x - sim.enemyX) <= 16 &&
      pr.y >= MONARCH_GROUND_Y - 38 &&
      pr.y <= MONARCH_GROUND_Y + 6;
    if (hitEnemy) {
      sim.enemyHurtTimer = 0.26;
      sim.enemyX += 5;
      spawnBurst(
        sim,
        sim.enemyX - 4,
        Math.min(MONARCH_GROUND_Y - 12, pr.y),
        ["#3df2ff", "#c77dff", "#ff2e54"],
        6,
        54,
      );
      if (sim.enemyX >= 260) {
        spawnBurst(sim, sim.enemyX, MONARCH_GROUND_Y - 18, ["#9d4edd", "#3df2ff", "#080710"], 12, 74);
        sim.enemyRespawnTimer = 0.72;
      }
      sim.projectiles.splice(i, 1);
      continue;
    }
    if (pr.life >= pr.maxLife || pr.x > MONARCH_W + 16 || pr.y > MONARCH_GROUND_Y + 6) {
      sim.projectiles.splice(i, 1);
    }
  }

  // Ambient rising shoulder smoke wisps & mana embers
  if (Math.floor((sim.elapsed - dt) * 10) !== Math.floor(sim.elapsed * 10)) {
    const span = 50 + status.unlockedGenerals * 24 + status.sovereignTier * 6;
    const sx = Math.max(20, sim.monarchX - 36 + ((sim.elapsed * 107) % span));
    sim.particles.push({
      x: sx,
      y: MONARCH_GROUND_Y - 6 - ((sim.elapsed * 37) % 24),
      vx: (((sim.elapsed * 17) % 8) - 4) * 1.1,
      vy: -(18 + ((sim.elapsed * 23) % 16)),
      size: 2,
      color:
        status.redGate && Math.floor(sim.elapsed * 7) % 3 === 0
          ? "#ff2e54"
          : Math.floor(sim.elapsed * 11) % 2 === 0
            ? "#9d4edd"
            : "#3df2ff",
      life: 0,
      maxLife: 0.72,
      gravity: -8,
    });
  }
}

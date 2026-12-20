/**
 * Pure simulation & choreography for the "Lo-Fi Cat Desk" 16-bit body-doubling theme.
 * Contains zero DOM/canvas dependencies so it can be unit-tested in Node and mirrored 1:1 in Kotlin.
 */
import type { Derived } from "@do-it/scene-core";

export const LOFI_W = 300;
export const LOFI_H = 200;
export const LOFI_DESK_Y = 148;
export const LOFI_BOOMBOX_RECT = { x: 204, y: 30, w: 64, h: 26 } as const;

export type LofiStage =
  | "rain-off"
  | "cozy-rain"
  | "clearing-moon"
  | "starry-predawn"
  | "golden-sunrise"
  | "late-vigil";

export type LofiCatAction = "none" | "wakeStretch" | "windowWatch" | "pawBoop" | "elbowNudge";

export type LofiParticleKind = "dust" | "note" | "heart" | "pollen" | "spark" | "steam";

export interface LofiStatus {
  stage: LofiStage;
  progress: number;
  timeUsed: number;
  pace: number;
  doneCount: number;
  total: number;
  lampOn: boolean;
  plantStage: 0 | 1 | 2 | 3 | 4;
  candleLevel: number;
  behindPace: boolean;
  stickyNotes: number;
  stackedPages: number;
  whisper: string;
}

export interface LofiRainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
}

export interface LofiCondensation {
  x: number;
  y: number;
  speed: number;
  len: number;
  wiggle: number;
}

export interface LofiDustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

export interface LofiSteamWisp {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  drift: number;
}

export interface LofiParticle {
  kind: LofiParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface LofiPopup {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface LofiSimState {
  elapsed: number;
  progressVis: number;
  rain: LofiRainDrop[];
  condensation: LofiCondensation[];
  dust: LofiDustMote[];
  steam: LofiSteamWisp[];
  particles: LofiParticle[];
  popups: LofiPopup[];
  nextCatActionIn: number;
  catAction: LofiCatAction;
  catActionTimer: number;
  catActionToggle: number;
  catEarPerkTimer: number;
  petTimer: number;
  eqPaletteIndex: number;
  lampFlashTimer: number;
  pageTurnTimer: number;
  sipTeaTimer: number;
  wakeTimer: number;
  plantPopTimer: number;
  sunriseBloomTimer: number;
  shootingStarTimer: number;
  shootingStarX: number;
  shootingStarY: number;
  butterflyPhase: number;
  rngState: number;
  nextSteamIn: number;
  nextShootingStarIn: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function nextRand(sim: LofiSimState): number {
  let x = sim.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  sim.rngState = x;
  return ((x >>> 0) % 10000) / 10000;
}

export const EQ_PALETTES: readonly [string, string, string, string][] = [
  ["#f4b860", "#ffdf9e", "#e8834a", "#f6ead7"],
  ["#8fd18b", "#4f9d69", "#ffdf9e", "#f6ead7"],
  ["#9bb8ff", "#c5d6ff", "#f4b860", "#f6ead7"],
  ["#ff9e7d", "#e8834a", "#f4b860", "#ffdf9e"],
];

export function computeLofiStatus(d: Derived): LofiStatus {
  const progress = clamp(d.progress, 0, 1);
  const timeUsed = Math.max(0, d.timeUsed);
  const pace = d.pace;
  const doneCount = d.doneCount;
  const total = d.total;

  let stage: LofiStage;
  let lampOn: boolean;
  let plantStage: 0 | 1 | 2 | 3 | 4;

  if (d.finale) {
    stage = "golden-sunrise";
    lampOn = false;
    plantStage = 4;
  } else if (timeUsed >= 1) {
    stage = "late-vigil";
    lampOn = true;
    plantStage = progress > 0.66 ? 3 : progress > 0.33 ? 2 : progress > 0 ? 1 : 0;
  } else if (progress <= 0 && doneCount === 0) {
    stage = "rain-off";
    lampOn = false;
    plantStage = 0;
  } else if (progress <= 0.33) {
    stage = "cozy-rain";
    lampOn = true;
    plantStage = 1;
  } else if (progress <= 0.66) {
    stage = "clearing-moon";
    lampOn = true;
    plantStage = 2;
  } else {
    stage = "starry-predawn";
    lampOn = true;
    plantStage = 3;
  }

  const candleLevel = clamp(1 - timeUsed, 0.08, 1);
  const behindPace = !d.finale && timeUsed < 1 && pace < -0.15;

  let stickyNotes = 0;
  if (doneCount > 0 || progress > 0) {
    stickyNotes = total >= 6 ? Math.min(6, doneCount) : Math.min(6, Math.max(1, Math.round(progress * 6)));
  }

  const stackedPages =
    doneCount === 0 && progress <= 0 ? 0 : Math.min(8, Math.max(1, Math.round(progress * 8)));

  let whisper: string;
  if (stage === "rain-off") {
    whisper = "Mochi is saving your spot...";
  } else if (stage === "late-vigil") {
    whisper = "3 AM vigil. Still here with you.";
  } else if (stage === "golden-sunrise") {
    whisper = "Nice work! Take a warm breath.";
  } else if (behindPace) {
    whisper = "One tiny step is enough.";
  } else {
    whisper = "Quiet flow... right here with you.";
  }

  return {
    stage,
    progress,
    timeUsed,
    pace,
    doneCount,
    total,
    lampOn,
    plantStage,
    candleLevel,
    behindPace,
    stickyNotes,
    stackedPages,
    whisper,
  };
}

export function getMochiPosition(sim: LofiSimState, status: LofiStatus): { x: number; y: number } {
  if (status.stage === "rain-off") {
    return { x: 162, y: 156 };
  }
  if (status.stage === "golden-sunrise") {
    return { x: 58, y: 132 };
  }
  if (status.stage === "late-vigil" || sim.catAction === "elbowNudge") {
    return { x: 146, y: 158 };
  }
  return { x: 244, y: 158 };
}

export function getMochiHitbox(sim: LofiSimState, status: LofiStatus): { x: number; y: number; w: number; h: number } {
  const pos = getMochiPosition(sim, status);
  return { x: pos.x - 24, y: pos.y - 34, w: 48, h: 38 };
}

function addPopup(sim: LofiSimState, text: string, x: number, y: number, color: string, maxLife = 1.65) {
  sim.popups.push({ text, x, y, vy: -12, life: 0, maxLife, color });
  if (sim.popups.length > 6) sim.popups.shift();
}

function addParticle(
  sim: LofiSimState,
  kind: LofiParticleKind,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  maxLife: number,
) {
  sim.particles.push({ kind, x, y, vx, vy, life: 0, maxLife, color });
  if (sim.particles.length > 52) sim.particles.shift();
}

export function createLofiSim(status: LofiStatus): LofiSimState {
  const sim: LofiSimState = {
    elapsed: 0,
    progressVis: status.progress,
    rain: [],
    condensation: [],
    dust: [],
    steam: [],
    particles: [],
    popups: [],
    nextCatActionIn: 12.5,
    catAction: "none",
    catActionTimer: 0,
    catActionToggle: 0,
    catEarPerkTimer: 0,
    petTimer: 0,
    eqPaletteIndex: 0,
    lampFlashTimer: 0,
    pageTurnTimer: 0,
    sipTeaTimer: 0,
    wakeTimer: 0,
    plantPopTimer: 0,
    sunriseBloomTimer: 0,
    shootingStarTimer: 0,
    shootingStarX: 40,
    shootingStarY: 42,
    butterflyPhase: 0,
    rngState: 0x64a17e2d,
    nextSteamIn: 0.25,
    nextShootingStarIn: 2.2,
  };

  for (let i = 0; i < 34; i++) {
    sim.rain.push({
      x: 14 + nextRand(sim) * 140,
      y: 34 + nextRand(sim) * 90,
      speed: 78 + nextRand(sim) * 44,
      len: 7 + Math.floor(nextRand(sim) * 6),
    });
  }

  // 8 persistent glass condensation droplets slowly trickling down the window panes
  const dropCols = [26, 44, 62, 74, 96, 114, 128, 139];
  for (let i = 0; i < 8; i++) {
    sim.condensation.push({
      x: dropCols[i],
      y: 38 + ((i * 19) % 72),
      speed: 5 + (i % 3) * 2.4,
      len: 3 + (i % 2) * 2,
      wiggle: i * 1.17,
    });
  }

  for (let i = 0; i < 16; i++) {
    sim.dust.push({
      x: 112 + nextRand(sim) * 148,
      y: 90 + nextRand(sim) * 60,
      vx: -4 + nextRand(sim) * 8,
      vy: -3 - nextRand(sim) * 5,
      phase: nextRand(sim) * Math.PI * 2,
    });
  }

  for (let i = 0; i < 5; i++) {
    sim.steam.push({
      x: 213 + (i % 2 === 0 ? -1 : 2),
      y: 136 - i * 4,
      age: i * 0.45,
      maxAge: 2.2,
      drift: (i % 2 === 0 ? -1 : 1) * 3.5,
    });
  }

  return sim;
}

export function triggerLofiFinale(sim: LofiSimState): void {
  sim.sunriseBloomTimer = 2.2;
  addPopup(sim, "SESSION CLEAR!", 150, 74, "#ffdf9e", 2.4);
  const colors = ["#ffdf9e", "#f4b860", "#ff9e7d", "#f6ead7"];
  for (let i = 0; i < 20; i++) {
    const a = (Math.PI * 2 * i) / 20;
    const sp = 14 + nextRand(sim) * 28;
    addParticle(
      sim,
      "pollen",
      80 + nextRand(sim) * 140,
      58 + nextRand(sim) * 70,
      Math.cos(a) * sp * 0.7,
      -10 - nextRand(sim) * 20,
      colors[i % colors.length],
      1.6 + nextRand(sim) * 1.1,
    );
  }
}

export function triggerLofiStepComplete(
  sim: LofiSimState,
  prevStatus: LofiStatus,
  nextStatus: LofiStatus,
): void {
  const wokeFromDark = prevStatus.stage === "rain-off" && nextStatus.stage !== "rain-off";
  if (wokeFromDark) {
    sim.lampFlashTimer = 0.7;
    sim.catAction = "wakeStretch";
    sim.catActionTimer = 2.0;
    sim.nextCatActionIn = 12.0;
    const mochi = getMochiPosition(sim, nextStatus);
    addPopup(sim, "mrrp?", mochi.x, mochi.y - 38, "#f7c797", 1.8);
    addPopup(sim, "LO-FI ON", 236, 56, "#ffdf9e", 1.8);
  }

  sim.pageTurnTimer = 1.8;
  sim.plantPopTimer = 0.8;
  addPopup(sim, "STEP CLEAR", 174, 114, "#f4b860", 1.6);

  const noteColors = EQ_PALETTES[sim.eqPaletteIndex % EQ_PALETTES.length];
  for (let i = 0; i < 3; i++) {
    addParticle(
      sim,
      "note",
      224 + i * 10,
      36,
      -5 + i * 5,
      -16 - nextRand(sim) * 8,
      noteColors[i % noteColors.length],
      1.4,
    );
  }
  for (let i = 0; i < 10; i++) {
    addParticle(
      sim,
      "dust",
      152 + nextRand(sim) * 44,
      138 + nextRand(sim) * 10,
      -16 + nextRand(sim) * 32,
      -20 - nextRand(sim) * 20,
      i % 2 === 0 ? "#ffdf9e" : "#f4b860",
      1.0 + nextRand(sim) * 0.5,
    );
  }

  if (nextStatus.stage === "golden-sunrise" && prevStatus.stage !== "golden-sunrise") {
    triggerLofiFinale(sim);
  }
}

export function triggerLofiWake(sim: LofiSimState): void {
  sim.wakeTimer = 1.8;
  sim.sipTeaTimer = 1.8;
  sim.catEarPerkTimer = 1.5;
  sim.nextSteamIn = 0.05;
  for (let i = 0; i < 4; i++) {
    sim.steam.push({
      x: 212 + (i % 3) * 2,
      y: 136 - i * 2,
      age: 0,
      maxAge: 2.3,
      drift: (i % 2 === 0 ? -1 : 1) * 4,
    });
  }
  if (sim.steam.length > 10) sim.steam.splice(0, sim.steam.length - 10);
}

export function triggerLofiTap(
  sim: LofiSimState,
  status: LofiStatus,
  x: number,
  y: number,
): "cat" | "boombox" | null {
  const cat = getMochiHitbox(sim, status);
  if (x >= cat.x && x <= cat.x + cat.w && y >= cat.y && y <= cat.y + cat.h) {
    sim.petTimer = 1.6;
    sim.catEarPerkTimer = 1.2;
    const pos = getMochiPosition(sim, status);
    addPopup(sim, "purrr~", pos.x, pos.y - 38, "#ff9e7d", 1.5);
    for (let i = 0; i < 4; i++) {
      addParticle(
        sim,
        "heart",
        pos.x - 10 + i * 7,
        pos.y - 26,
        -6 + i * 4,
        -18 - nextRand(sim) * 8,
        i % 2 === 0 ? "#ff9e7d" : "#f7c797",
        1.25 + nextRand(sim) * 0.35,
      );
    }
    return "cat";
  }

  if (
    x >= LOFI_BOOMBOX_RECT.x &&
    x <= LOFI_BOOMBOX_RECT.x + LOFI_BOOMBOX_RECT.w &&
    y >= LOFI_BOOMBOX_RECT.y &&
    y <= LOFI_BOOMBOX_RECT.y + LOFI_BOOMBOX_RECT.h
  ) {
    sim.eqPaletteIndex = (sim.eqPaletteIndex + 1) % EQ_PALETTES.length;
    const palette = EQ_PALETTES[sim.eqPaletteIndex];
    addPopup(sim, "TRACK +1", 236, 56, palette[0], 1.25);
    for (let i = 0; i < 4; i++) {
      addParticle(
        sim,
        "note",
        214 + i * 14,
        34,
        -8 + i * 5,
        -16 - nextRand(sim) * 10,
        palette[i % palette.length],
        1.35 + nextRand(sim) * 0.3,
      );
    }
    return "boombox";
  }

  return null;
}

export function stepLofiSim(sim: LofiSimState, status: LofiStatus, rawDt: number): void {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  sim.elapsed += dt;
  sim.progressVis += (status.progress - sim.progressVis) * (1 - Math.exp(-dt * 6));
  sim.butterflyPhase += dt * 1.9;

  if (sim.lampFlashTimer > 0) sim.lampFlashTimer = Math.max(0, sim.lampFlashTimer - dt);
  if (sim.pageTurnTimer > 0) sim.pageTurnTimer = Math.max(0, sim.pageTurnTimer - dt);
  if (sim.sipTeaTimer > 0) sim.sipTeaTimer = Math.max(0, sim.sipTeaTimer - dt);
  if (sim.wakeTimer > 0) sim.wakeTimer = Math.max(0, sim.wakeTimer - dt);
  if (sim.petTimer > 0) sim.petTimer = Math.max(0, sim.petTimer - dt);
  if (sim.catEarPerkTimer > 0) sim.catEarPerkTimer = Math.max(0, sim.catEarPerkTimer - dt);
  if (sim.plantPopTimer > 0) sim.plantPopTimer = Math.max(0, sim.plantPopTimer - dt);
  if (sim.sunriseBloomTimer > 0) sim.sunriseBloomTimer = Math.max(0, sim.sunriseBloomTimer - dt);

  // Rain streaks
  const rainMult = status.behindPace ? 1.38 : status.stage === "clearing-moon" ? 0.65 : status.stage === "late-vigil" ? 0.72 : 1.0;
  for (const r of sim.rain) {
    r.x -= dt * 22 * rainMult;
    r.y += dt * r.speed * rainMult;
    if (r.y > 128 || r.x < 10) {
      r.x = 16 + nextRand(sim) * 144;
      r.y = 32 - nextRand(sim) * 14;
    }
  }

  // 8 persistent glass condensation droplets
  for (const c of sim.condensation) {
    c.y += dt * c.speed * (status.behindPace ? 1.25 : 1.0);
    if (c.y > 123) {
      c.y = 36 + nextRand(sim) * 6;
      c.x = 20 + nextRand(sim) * 120;
    }
  }

  // Floating warm dust motes under lamp cone
  for (const m of sim.dust) {
    m.x += (m.vx + Math.sin(sim.elapsed * 1.4 + m.phase) * 3) * dt;
    m.y += m.vy * dt;
    if (m.y < 88) {
      m.y = 152;
      m.x = 114 + nextRand(sim) * 142;
    }
    if (m.x < 102) m.x = 264;
    if (m.x > 266) m.x = 104;
  }

  // Mug steam wisps
  sim.nextSteamIn -= dt;
  const steamCadence = status.stage === "starry-predawn" ? 0.28 : 0.42;
  if (sim.nextSteamIn <= 0) {
    sim.nextSteamIn = steamCadence;
    sim.steam.push({
      x: 213 + (nextRand(sim) - 0.5) * 4,
      y: 136,
      age: 0,
      maxAge: status.stage === "starry-predawn" ? 2.6 : 2.1,
      drift: (nextRand(sim) - 0.5) * 8,
    });
    if (sim.steam.length > 9) sim.steam.shift();
  }
  for (let i = sim.steam.length - 1; i >= 0; i--) {
    const s = sim.steam[i];
    s.age += dt;
    s.y -= dt * 11;
    s.x += (Math.sin(sim.elapsed * 3.1 + i) * 3 + s.drift * 0.25) * dt;
    if (s.age >= s.maxAge) sim.steam.splice(i, 1);
  }

  // Periodic shooting star during starry-predawn
  if (sim.shootingStarTimer > 0) {
    sim.shootingStarTimer = Math.max(0, sim.shootingStarTimer - dt);
  } else if (status.stage === "starry-predawn") {
    sim.nextShootingStarIn -= dt;
    if (sim.nextShootingStarIn <= 0) {
      sim.shootingStarTimer = 0.85;
      sim.shootingStarX = 24 + nextRand(sim) * 46;
      sim.shootingStarY = 38 + nextRand(sim) * 20;
      sim.nextShootingStarIn = 5.5 + nextRand(sim) * 5.0;
    }
  }

  // Autonomous cat micro-behaviors every 12-18s during active stages
  if (sim.catActionTimer > 0) {
    sim.catActionTimer = Math.max(0, sim.catActionTimer - dt);
    if (sim.catActionTimer <= 0) {
      sim.catAction = "none";
      sim.nextCatActionIn = 12 + nextRand(sim) * 6;
    }
  } else if (status.stage === "cozy-rain" || status.stage === "clearing-moon" || status.stage === "starry-predawn") {
    sim.nextCatActionIn -= dt;
    if (sim.nextCatActionIn <= 0) {
      if (status.behindPace && nextRand(sim) < 0.72) {
        sim.catAction = "elbowNudge";
      } else {
        sim.catAction = sim.catActionToggle % 2 === 0 ? "windowWatch" : "pawBoop";
        sim.catActionToggle++;
      }
      sim.catActionTimer = 3.0;
    }
  } else {
    sim.catAction = "none";
  }

  // Active particles
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const pt = sim.particles[i];
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === "dust" || pt.kind === "spark") pt.vy += 18 * dt;
    if (pt.kind === "note" || pt.kind === "heart") pt.x += Math.sin(pt.life * 6 + i) * 8 * dt;
    if (pt.life >= pt.maxLife) sim.particles.splice(i, 1);
  }

  // Floating popups
  for (let i = sim.popups.length - 1; i >= 0; i--) {
    const pop = sim.popups[i];
    pop.life += dt;
    pop.y += pop.vy * dt;
    pop.vy *= Math.exp(-dt * 2.2);
    if (pop.life >= pop.maxLife) sim.popups.splice(i, 1);
  }
}

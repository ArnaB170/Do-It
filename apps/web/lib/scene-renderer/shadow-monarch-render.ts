/**
 * Pure 300x200 Canvas 2D pixel-art renderer for the "Shadow Monarch" theme:
 * True OLED obsidian cavern (#07070e), layered Gothic arches, swirling Blue/Crimson Gate,
 * colossal background Stone Boss Statue, 30%-opacity wet obsidian floor reflections,
 * 5-general live shadow army + synchronized royal kneel, 2.4s "A R I S E" extraction cutscene,
 * and holographic blue Hunter System HUD.
 */
import {
  GENERAL_ORDER,
  MONARCH_GATE_X,
  MONARCH_GROUND_Y,
  MONARCH_H,
  MONARCH_STATUE_X,
  MONARCH_W,
  type GeneralKind,
  type MonarchSimState,
  type MonarchStatus,
} from "./shadow-monarch-logic";
import {
  GENERAL_SPRITES,
  HUNTER_PORTRAIT,
  MONARCH_PORTRAIT,
  MONARCH_SPRITES,
  SENTINEL_SPRITES,
  drawMonarchSprite,
} from "./shadow-monarch-sprites";
import { drawPixelText, measurePixelText } from "./pixel-battle-sprites";

function drawPixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  const rr = r * r;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(Math.max(0, rr - dy * dy)));
    ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
  }
}

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const ratio = 1 - (dy * dy) / (ry * ry);
    if (ratio < 0) continue;
    const span = Math.floor(rx * Math.sqrt(ratio));
    ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
  }
}

function drawEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  steps = 84,
) {
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(px, py, 2, 1);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const px = Math.round(x0 + (dx * i) / steps);
    const py = Math.round(y0 + (dy * i) / steps);
    ctx.fillRect(px, py, thickness, thickness);
  }
}

function drawCavernBackdrop(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const t = reducedMotion ? 0 : sim.elapsed;

  // True OLED obsidian void top cavern (overscanned to avoid shake gaps)
  ctx.fillStyle = "#07070e";
  ctx.fillRect(-12, -12, MONARCH_W + 24, MONARCH_GROUND_Y + 12);

  // Subtle ambient lower horizon glow (crimson in Red Gate, royal violet/cyan otherwise)
  const bandCol = status.redGate
    ? "rgba(217, 56, 72, 0.14)"
    : status.tier === "complete"
      ? "rgba(255, 210, 76, 0.08)"
      : "rgba(90, 24, 154, 0.14)";
  ctx.fillStyle = bandCol;
  ctx.fillRect(-12, 118, MONARCH_W + 24, 48);
  ctx.fillStyle = status.redGate ? "rgba(217, 56, 72, 0.08)" : "rgba(61, 242, 255, 0.05)";
  ctx.fillRect(-12, 146, MONARCH_W + 24, 20);

  // Distant Gothic stone pillars with subtle glowing dungeon runes
  const pillarXs = [14, 96, 178, 276];
  for (const px of pillarXs) {
    ctx.fillStyle = "#0d0e1a";
    ctx.fillRect(px, 26, 16, MONARCH_GROUND_Y - 26);
    ctx.fillStyle = "#16182c";
    ctx.fillRect(px + 2, 26, 4, MONARCH_GROUND_Y - 26);
    ctx.fillStyle = "#232642";
    ctx.fillRect(px - 2, 34, 20, 4);
    ctx.fillRect(px - 2, MONARCH_GROUND_Y - 6, 20, 6);
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = status.redGate ? "#ff2e54" : "#3df2ff";
    ctx.fillRect(px + 8, 56, 1, 10);
    ctx.fillRect(px + 7, 74, 3, 1);
    ctx.fillRect(px + 8, 86, 1, 8);
    ctx.restore();
  }

  // Upper cavern stalactite arch silhouette
  ctx.fillStyle = "#0a0b15";
  ctx.fillRect(-12, 26, MONARCH_W + 24, 8);
  for (let x = 0; x < MONARCH_W; x += 18) {
    const h = 6 + ((x * 13) % 14);
    ctx.fillRect(x, 26, 10, h);
    ctx.fillRect(x + 2, 26 + h, 5, 4);
  }

  // Background shadow legion glowing cyan eyes for sovereignTier >= 1 (steps 6+)
  if (status.sovereignTier > 0 || status.tier === "complete") {
    const eyePairs = Math.min(10, status.tier === "complete" ? 8 : status.sovereignTier * 2 + 2);
    for (let i = 0; i < eyePairs; i++) {
      const ex = 26 + ((i * 29) % 248);
      if (Math.abs(ex - MONARCH_STATUE_X) < 26 || Math.abs(ex - MONARCH_GATE_X) < 22) continue;
      const ey = 132 + (i % 3) * 10;
      const pulse = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(t * 3.5 + i);
      ctx.save();
      ctx.globalAlpha = 0.55 * pulse;
      ctx.fillStyle = "#3df2ff";
      ctx.fillRect(ex, ey, 2, 1);
      ctx.fillRect(ex + 4, ey, 2, 1);
      ctx.restore();
    }
  }
}

function drawDungeonGate(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const gx = MONARCH_GATE_X;
  const gy = MONARCH_GROUND_Y;
  const t = reducedMotion ? 0 : sim.elapsed;

  if (sim.gateShattered) {
    // Broken portal frame shards after 100% finale shatter
    ctx.fillStyle = "#181a33";
    ctx.fillRect(gx - 22, gy - 12, 10, 12);
    ctx.fillRect(gx + 12, gy - 16, 10, 16);
    ctx.fillStyle = "#292e4a";
    ctx.fillRect(gx - 20, gy - 11, 4, 8);
    ctx.fillRect(gx + 14, gy - 14, 4, 10);
    ctx.fillStyle = "#ffd24c";
    ctx.fillRect(gx - 12, gy - 2, 24, 1);
    return;
  }

  const isRed = status.redGate;
  const outer = isRed ? "#b51938" : "#189cc4";
  const mid = isRed ? "#ff2e54" : "#3df2ff";
  const core = isRed ? "#ffd6de" : "#d8fbff";
  const wobble = reducedMotion ? 0 : Math.round(Math.sin(t * 5) * 1.4);

  // Subtle ambient halo behind gate
  ctx.save();
  ctx.globalAlpha = 0.22;
  drawPixelEllipse(ctx, gx, gy - 36, 26 + Math.abs(wobble), 38, outer);
  ctx.restore();

  // Outer carved stone portal arch
  ctx.fillStyle = "#121424";
  ctx.fillRect(gx - 22, gy - 72, 44, 72);
  ctx.fillStyle = "#232740";
  ctx.fillRect(gx - 20, gy - 70, 40, 70);
  ctx.fillStyle = "#080710";
  ctx.fillRect(gx - 15, gy - 64, 30, 64);

  // Swirling layered pixel vortex
  drawPixelEllipse(ctx, gx, gy - 32, 14, 28, outer);
  drawPixelEllipse(ctx, gx + wobble, gy - 32, 10, 22, mid);
  drawPixelEllipse(ctx, gx - wobble, gy - 32, 5, 13, core);

  // Rotating energy specks inside vortex
  if (!reducedMotion) {
    for (let i = 0; i < 6; i++) {
      const a = t * 3.4 + (i * Math.PI * 2) / 6;
      const sx = Math.round(gx + Math.cos(a) * 10);
      const sy = Math.round(gy - 32 + Math.sin(a) * 21);
      ctx.fillStyle = i % 2 === 0 ? core : mid;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
}

function drawBossStatue(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const sx = MONARCH_STATUE_X;
  const gy = MONARCH_GROUND_Y;
  const t = reducedMotion ? 0 : sim.elapsed;

  if (sim.statueShattered) {
    // Shattered rubble pedestal at 100% finale
    ctx.fillStyle = "#141626";
    ctx.fillRect(sx - 30, gy - 12, 60, 12);
    ctx.fillStyle = "#292e4a";
    ctx.fillRect(sx - 26, gy - 14, 20, 8);
    ctx.fillRect(sx + 6, gy - 16, 18, 10);
    ctx.fillStyle = "#5b6487";
    ctx.fillRect(sx - 22, gy - 14, 8, 2);
    ctx.fillRect(sx + 8, gy - 16, 10, 2);
    ctx.fillStyle = "#3df2ff";
    ctx.fillRect(sx - 4, gy - 8, 2, 2);
    ctx.fillRect(sx + 12, gy - 6, 3, 2);
    ctx.fillStyle = "#9d4edd";
    ctx.fillRect(sx - 18, gy - 5, 3, 2);
    return;
  }

  // Pedestal base
  ctx.fillStyle = "#0e101d";
  ctx.fillRect(sx - 30, gy - 16, 60, 16);
  ctx.fillStyle = "#1b1f36";
  ctx.fillRect(sx - 26, gy - 14, 52, 14);
  ctx.fillStyle = "#292e4a";
  ctx.fillRect(sx - 26, gy - 14, 52, 2);

  // Colossal seated stone boss torso + shoulders + crowned head
  ctx.fillStyle = "#141728";
  ctx.fillRect(sx - 24, gy - 66, 48, 52);
  ctx.fillStyle = "#1f233b";
  ctx.fillRect(sx - 20, gy - 64, 40, 48);
  // Broad pauldrons & folded arms
  ctx.fillStyle = "#292e4a";
  ctx.fillRect(sx - 28, gy - 62, 12, 22);
  ctx.fillRect(sx + 16, gy - 62, 12, 22);
  ctx.fillRect(sx - 14, gy - 44, 28, 12);
  ctx.fillStyle = "#181a33";
  ctx.fillRect(sx - 2, gy - 44, 4, 12);

  // Crowned head
  ctx.fillStyle = "#141728";
  ctx.fillRect(sx - 14, gy - 86, 28, 24);
  ctx.fillStyle = "#292e4a";
  ctx.fillRect(sx - 12, gy - 84, 24, 20);
  // Crown spikes
  ctx.fillRect(sx - 12, gy - 92, 4, 8);
  ctx.fillRect(sx - 2, gy - 96, 4, 12);
  ctx.fillRect(sx + 8, gy - 92, 4, 8);
  // Stone rim highlight
  ctx.fillStyle = "#485175";
  ctx.fillRect(sx - 12, gy - 84, 24, 2);
  ctx.fillRect(sx - 26, gy - 62, 8, 2);

  // Creepy sinister stone grin
  ctx.fillStyle = "#080710";
  ctx.fillRect(sx - 8, gy - 70, 16, 3);
  ctx.fillStyle = "#5b6487";
  for (let gx = -6; gx <= 4; gx += 4) {
    ctx.fillRect(sx + gx, gy - 70, 2, 2);
  }

  // Awakening Red Laser Eyes (dormant dim at 0%, blazing crimson in Red Gate/raid!)
  if (status.tier !== "dormant" || status.redGate) {
    const laser = status.redGate || sim.statueCrackProgress > 0;
    const eyeCol = laser ? "#ff2e54" : "#b51938";
    const hiCol = laser ? "#ffd6de" : "#ff5c6c";
    ctx.fillStyle = eyeCol;
    ctx.fillRect(sx - 9, gy - 78, 6, 3);
    ctx.fillRect(sx + 3, gy - 78, 6, 3);
    ctx.fillStyle = hiCol;
    ctx.fillRect(sx - 7, gy - 77, 3, 1);
    ctx.fillRect(sx + 4, gy - 77, 3, 1);

    if (laser && !reducedMotion) {
      const beamAlpha = 0.25 + 0.15 * Math.sin(t * 14);
      ctx.save();
      ctx.globalAlpha = beamAlpha;
      drawPixelLine(ctx, sx - 6, gy - 77, sx - 64, gy - 26, "#ff2e54", 2);
      drawPixelLine(ctx, sx + 6, gy - 77, sx - 44, gy - 20, "#ff2e54", 2);
      ctx.restore();
    }
  }

  // Glowing violet spiderweb cracks during 100% finale shatter combo
  if (sim.statueCrackProgress > 0.05) {
    const p = sim.statueCrackProgress;
    drawPixelLine(ctx, sx, gy - 50, sx - Math.round(20 * p), gy - 72, "#c77dff", 1);
    drawPixelLine(ctx, sx, gy - 50, sx + Math.round(22 * p), gy - 68, "#3df2ff", 1);
    drawPixelLine(ctx, sx, gy - 50, sx - Math.round(16 * p), gy - 22, "#e0aaff", 1);
    drawPixelLine(ctx, sx, gy - 50, sx + Math.round(18 * p), gy - 26, "#9d4edd", 1);
    if (p > 0.45) {
      drawPixelLine(ctx, sx - 10, gy - 62, sx + 10, gy - 84, "#3df2ff", 1);
      drawPixelLine(ctx, sx + 6, gy - 60, sx - 14, gy - 38, "#ffffff", 1);
    }
  }
}

function getGeneralPositions(status: MonarchStatus): { kind: GeneralKind; x: number; y: number }[] {
  if (status.tier === "complete") {
    // Synchronized royal bow formation flanking center-stage Sovereign Monarch
    return [
      { kind: "mage", x: 58, y: MONARCH_GROUND_Y },
      { kind: "knight", x: 96, y: MONARCH_GROUND_Y },
      { kind: "tank", x: 204, y: MONARCH_GROUND_Y },
      { kind: "assassin", x: 242, y: MONARCH_GROUND_Y },
      { kind: "wyvern", x: 264, y: MONARCH_GROUND_Y },
    ];
  }
  return [
    { kind: "knight", x: 152, y: MONARCH_GROUND_Y },
    { kind: "tank", x: 180, y: MONARCH_GROUND_Y },
    { kind: "mage", x: 66, y: MONARCH_GROUND_Y - 12 },
    { kind: "assassin", x: 196, y: MONARCH_GROUND_Y },
    { kind: "wyvern", x: 136, y: 70 },
  ];
}

function drawWetFloorAndReflections(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const gy = MONARCH_GROUND_Y;
  const t = reducedMotion ? 0 : sim.elapsed;
  const ripple = reducedMotion ? 0 : Math.round(Math.sin(t * 4.5));

  // Obsidian wet tile floor base (overscanned to avoid shake edge gap)
  ctx.fillStyle = "#090914";
  ctx.fillRect(-12, gy, MONARCH_W + 24, MONARCH_H - gy + 12);
  ctx.fillStyle = "#181a30";
  ctx.fillRect(-12, gy, MONARCH_W + 24, 1);

  // Subtle tile perspective lines
  ctx.fillStyle = "#111326";
  for (let y = gy + 7; y < MONARCH_H; y += 9) {
    ctx.fillRect(-12, y, MONARCH_W + 24, 1);
  }
  for (let x = 22; x < MONARCH_W; x += 36) {
    ctx.fillRect(x, gy + 1, 1, MONARCH_H - gy);
  }

  // 30%-opacity vertically flipped reflections below floor line!
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, gy + 1, MONARCH_W, MONARCH_H - gy - 1);
  ctx.clip();

  // Gate reflection glow
  if (!sim.gateShattered) {
    ctx.globalAlpha = 0.28;
    drawPixelEllipse(ctx, MONARCH_GATE_X + ripple, gy + 16, 16, 16, status.redGate ? "#ff2e54" : "#3df2ff");
  }

  // Monarch vertically flipped reflection (30% opacity silhouette + cyan eyes)
  const monarchSprite = MONARCH_SPRITES[sim.monarchPose];
  drawMonarchSprite(ctx, monarchSprite, Math.round(sim.monarchX) + ripple, gy + 1, {
    scale: 2,
    flipX: sim.monarchFlipX,
    flipY: true,
    alpha: 0.3,
  });

  // Summoned shadow generals vertically flipped cyan eye reflections (30% opacity)
  const positions = getGeneralPositions(status);
  const frameAlt = !reducedMotion && Math.sin(t * 5) >= 0;
  for (let i = 0; i < status.unlockedGenerals; i++) {
    const pos = positions[i];
    if (pos.kind === "wyvern" && status.tier !== "complete") continue;
    const spSet = GENERAL_SPRITES[pos.kind];
    const sp = status.tier === "complete" ? spSet.kneel : frameAlt ? spSet.f1 : spSet.f0;
    const flipX = status.tier === "complete" && pos.x > 150;
    const gx = pos.kind === "assassin" && sim.assassinBlinkTimer > 0 && status.tier !== "complete" ? sim.assassinStrikeX : pos.x;
    drawMonarchSprite(ctx, sp, gx - ripple, gy + 1, {
      scale: 1,
      flipX,
      flipY: true,
      alpha: 0.3,
    });
  }

  // Horizontal scanline ripple sheen
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = "#07070e";
  for (let y = gy + 2; y < MONARCH_H; y += 2) {
    ctx.fillRect(0, y, MONARCH_W, 1);
  }
  ctx.restore();

  // Floor touch/wake/shockwave ripples
  for (const r of sim.ripples) {
    const rx = Math.round(8 + r.progress * 52);
    const ry = Math.max(3, Math.round(rx * 0.24));
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, 1 - r.progress);
    drawEllipseRing(ctx, r.x, r.y + 2, rx, ry, r.color, 72);
    ctx.restore();
  }
}

function drawEyeRibbon(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, color: string) {
  for (let i = 0; i < 4; i++) {
    const ox = -i * 2 - 1;
    const oy = Math.round(Math.sin(t * 14 + i * 0.9) * 1.4);
    ctx.save();
    ctx.globalAlpha = 0.72 - i * 0.16;
    ctx.fillStyle = color;
    ctx.fillRect(x + ox, y + oy, 2, 1);
    ctx.restore();
  }
}

function drawSquadAndMonarch(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const t = reducedMotion ? 0 : sim.elapsed;
  const frameAlt = !reducedMotion && Math.sin(t * 6.5) >= 0;
  const wakeActive = !reducedMotion && sim.wakeFlareTimer > 0;
  const wakeAlpha = wakeActive ? Math.min(1, sim.wakeFlareTimer / 0.5) : 0;

  // 4-ghost violet afterimage trail during Monarch phantom dash
  for (const ghost of sim.afterimages) {
    drawMonarchSprite(ctx, MONARCH_SPRITES[ghost.pose], Math.round(ghost.x), Math.round(ghost.y), {
      scale: 2,
      alpha: Math.max(0.08, ghost.alpha * 0.55),
      tintColor: "#9d4edd",
    });
  }

  // Rising Sovereign aura behind Monarch when rank >= S / complete / wake flare
  if (!reducedMotion && (status.unlockedGenerals >= 4 || status.tier === "complete" || wakeActive)) {
    const auraCol = status.tier === "complete" ? "#ffd24c" : wakeActive ? "#3df2ff" : "#9d4edd";
    ctx.save();
    ctx.globalAlpha = wakeActive ? 0.34 * wakeAlpha + 0.14 : 0.2;
    drawPixelEllipse(ctx, Math.round(sim.monarchX), MONARCH_GROUND_Y - 26, 22, 30, auraCol);
    drawPixelEllipse(ctx, Math.round(sim.monarchX), MONARCH_GROUND_Y - 28, 15, 24, "#e0aaff");
    ctx.restore();
  }

  // 5 Unlockable Shadow Generals
  const positions = getGeneralPositions(status);
  for (let i = 0; i < status.unlockedGenerals; i++) {
    const pos = positions[i];
    const spSet = GENERAL_SPRITES[pos.kind];
    const isKneeling = status.tier === "complete";
    const sp = isKneeling ? spSet.kneel : frameAlt ? spSet.f1 : spSet.f0;
    const drawX =
      pos.kind === "wyvern" && !isKneeling
        ? sim.wyvernX
        : pos.kind === "assassin" && sim.assassinBlinkTimer > 0 && !isKneeling
          ? sim.assassinStrikeX
          : pos.x;
    const drawY =
      pos.kind === "wyvern" && !isKneeling
        ? sim.wyvernY
        : pos.kind === "mage" && !isKneeling
          ? Math.round(pos.y + Math.sin(t * 3.5) * 3)
          : pos.y;
    const flipX = isKneeling && pos.x > 150;

    // Ground contact shadow
    if (pos.kind !== "wyvern" || isKneeling) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawPixelEllipse(ctx, drawX, MONARCH_GROUND_Y, 10, 2, "#04040a");
      ctx.restore();
    }

    // High Shadow Mage spinning rune circle
    if (pos.kind === "mage" && !isKneeling) {
      drawEllipseRing(ctx, drawX, drawY + 2, 13, 4, sim.mageCastTimer > 0 ? "#c7faff" : "#3df2ff", 48);
    }

    drawMonarchSprite(ctx, sp, drawX, drawY, { scale: 1, flipX });

    // Iron Vanguard cyan hex-barrier pulse
    if (pos.kind === "tank" && sim.tankPulseTimer > 0 && !isKneeling) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.8, sim.tankPulseTimer * 1.5);
      drawEllipseRing(ctx, drawX + 12, drawY - 12, 8, 12, "#3df2ff", 24);
      ctx.restore();
    }

    // Assassin X claw flurry on blink strike
    if (pos.kind === "assassin" && sim.assassinBlinkTimer > 0 && !isKneeling) {
      drawPixelLine(ctx, drawX + 4, drawY - 22, drawX + 20, drawY - 6, "#3df2ff", 2);
      drawPixelLine(ctx, drawX + 20, drawY - 22, drawX + 4, drawY - 6, "#e0aaff", 2);
    }

    // 4-frame cyan eye-ribbons on active generals
    if (!reducedMotion && !isKneeling) {
      drawEyeRibbon(ctx, drawX, drawY - (pos.kind === "wyvern" ? 11 : 18), t + i, "#3df2ff");
    }

    // Sovereign wake eye-flare across summoned generals
    if (wakeActive) {
      ctx.save();
      ctx.globalAlpha = wakeAlpha;
      const ey = drawY - (pos.kind === "wyvern" ? 10 : isKneeling ? 13 : 19);
      ctx.fillStyle = "#c7faff";
      ctx.fillRect(drawX - 5, ey, 11, 2);
      ctx.fillStyle = "#3df2ff";
      ctx.fillRect(drawX - 9, ey + 1, 19, 1);
      ctx.restore();
    }
  }

  // Ground shadow beneath Monarch
  ctx.save();
  ctx.globalAlpha = 0.56;
  drawPixelEllipse(ctx, Math.round(sim.monarchX), MONARCH_GROUND_Y, 18, 3, "#04040a");
  ctx.restore();

  // Monarch sprite drawn heroically at integer scale=2 (48x56 px)
  drawMonarchSprite(ctx, MONARCH_SPRITES[sim.monarchPose], Math.round(sim.monarchX), Math.round(sim.monarchY), {
    scale: 2,
    flipX: sim.monarchFlipX,
  });

  // Monarch cyan eye-ribbons & wake eye-flare
  if (status.tier !== "dormant" && !reducedMotion) {
    drawEyeRibbon(ctx, Math.round(sim.monarchX) - 2, MONARCH_GROUND_Y - 48, t, "#3df2ff");
  }
  if (wakeActive && status.tier !== "dormant") {
    ctx.save();
    ctx.globalAlpha = wakeAlpha;
    const mx = Math.round(sim.monarchX);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(mx - 6, MONARCH_GROUND_Y - 49, 14, 2);
    ctx.fillStyle = "#3df2ff";
    ctx.fillRect(mx - 14, MONARCH_GROUND_Y - 48, 30, 1);
    ctx.restore();
  }

  // Active Red-eyed Stone Dungeon Sentinel enemy on the right (hidden at 0% dormant & 100% complete)
  if (status.tier !== "dormant" && status.tier !== "complete" && sim.enemyRespawnTimer <= 0) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawPixelEllipse(ctx, Math.round(sim.enemyX), MONARCH_GROUND_Y, 12, 3, "#04040a");
    ctx.restore();
    const sentSp = frameAlt ? SENTINEL_SPRITES.march1 : SENTINEL_SPRITES.march0;
    drawMonarchSprite(ctx, sentSp, Math.round(sim.enemyX), MONARCH_GROUND_Y, {
      scale: 1,
      flipX: true,
      tintColor: sim.enemyHurtTimer > 0.08 ? "#ffffff" : undefined,
    });
  }
}

function drawCombatVfxAndCutscenes(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const t = reducedMotion ? 0 : sim.elapsed;

  // Squad projectiles (Knight crescent, Mage arcane bolts, Wyvern shadow-flame)
  for (const pr of sim.projectiles) {
    const px = Math.round(pr.x);
    const py = Math.round(pr.y);
    if (pr.kind === "crescent") {
      ctx.fillStyle = "#9d4edd";
      ctx.fillRect(px - 2, py - 9, 4, 18);
      ctx.fillStyle = "#e0aaff";
      ctx.fillRect(px + 1, py - 7, 2, 14);
      ctx.fillStyle = "#3df2ff";
      ctx.fillRect(px + 2, py - 4, 2, 8);
    } else if (pr.kind === "arcane") {
      drawPixelCircle(ctx, px, py, 3, "#3df2ff");
      drawPixelCircle(ctx, px, py, 1, "#ffffff");
      ctx.fillStyle = "#9d4edd";
      ctx.fillRect(px - 6, py - 1, 4, 2);
    } else {
      drawPixelCircle(ctx, px, py, 4, "#9d4edd");
      drawPixelCircle(ctx, px, py, 2, "#3df2ff");
      ctx.fillStyle = "#e0aaff";
      ctx.fillRect(px - 5, py - 4, 3, 3);
    }
  }

  // Beat 1: Giant twin-dagger cyan-violet X cross-slash
  if (sim.crossSlashTimer > 0) {
    const sx = sim.pillarX;
    const sy = MONARCH_GROUND_Y - 26;
    drawPixelLine(ctx, sx - 26, sy - 24, sx + 26, sy + 24, "#9d4edd", 4);
    drawPixelLine(ctx, sx - 24, sy - 22, sx + 24, sy + 22, "#3df2ff", 2);
    drawPixelLine(ctx, sx + 26, sy - 24, sx - 26, sy + 24, "#9d4edd", 4);
    drawPixelLine(ctx, sx + 24, sy - 22, sx - 24, sy + 22, "#ffffff", 2);
  }

  // Beat 2 & 3: Ambient dim + expanding Shadow Pool + rising tendrils
  if (sim.poolRadius > 1) {
    const rx = Math.round(sim.poolRadius);
    const ry = Math.max(3, Math.round(rx * 0.28));
    if (sim.ariseTimer > 1.25 && sim.ariseTimer <= 2.02) {
      ctx.fillStyle = "rgba(4, 3, 10, 0.56)";
      ctx.fillRect(0, 26, MONARCH_W, MONARCH_H - 26);
    }
    drawPixelEllipse(ctx, sim.pillarX, MONARCH_GROUND_Y + 2, rx + 3, ry + 2, "#9d4edd");
    drawPixelEllipse(ctx, sim.pillarX, MONARCH_GROUND_Y + 2, rx, ry, "#080710");
    drawEllipseRing(ctx, sim.pillarX, MONARCH_GROUND_Y + 2, rx, ry, "#3df2ff", 64);

    // Rising black shadow tendrils
    for (let i = -2; i <= 2; i++) {
      const tx = sim.pillarX + i * Math.round(rx * 0.3);
      const th = 8 + Math.abs(Math.round(Math.sin(t * 14 + i) * 14));
      ctx.fillStyle = "#080710";
      ctx.fillRect(tx - 1, MONARCH_GROUND_Y - th, 3, th);
      ctx.fillStyle = i % 2 === 0 ? "#9d4edd" : "#3df2ff";
      ctx.fillRect(tx, MONARCH_GROUND_Y - th, 1, 3);
    }
  }

  // Beat 3: Jagged floor-to-ceiling violet-cyan lightning pillar!
  if (sim.pillarTimer > 0) {
    const alpha = Math.min(1, sim.pillarTimer / 0.8);
    const halfW = Math.round(10 * alpha) + 2;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, alpha * 0.88);
    ctx.fillStyle = "#9d4edd";
    ctx.fillRect(sim.pillarX - halfW - 3, 26, (halfW + 3) * 2, MONARCH_GROUND_Y - 24);
    ctx.fillStyle = "#3df2ff";
    ctx.fillRect(sim.pillarX - halfW, 26, halfW * 2, MONARCH_GROUND_Y - 24);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(sim.pillarX - Math.max(1, Math.round(halfW * 0.45)), 26, Math.max(2, Math.round(halfW * 0.9)), MONARCH_GROUND_Y - 24);
    ctx.restore();
  }

  // Statue & Gate shattered stone/crystal shards
  for (const sh of sim.shards) {
    ctx.fillStyle = "#080710";
    ctx.fillRect(Math.round(sh.x) - 1, Math.round(sh.y) - 1, sh.size + 2, sh.size + 2);
    ctx.fillStyle = sh.color;
    ctx.fillRect(Math.round(sh.x), Math.round(sh.y), sh.size, sh.size);
  }

  // Mana / shadow particles
  for (const pt of sim.particles) {
    if (1 - pt.life / pt.maxLife <= 0.1) continue;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  // Impact white/violet flash (subtle so OLED cavern stays crisp and dramatic)
  if (!reducedMotion && sim.invertFlashTimer > 0) {
    ctx.fillStyle = "rgba(224, 170, 255, 0.36)";
    ctx.fillRect(-12, 26, MONARCH_W + 24, MONARCH_H - 14);
  } else if (!reducedMotion && sim.flashAlpha > 0.12) {
    ctx.fillStyle = `rgba(61, 242, 255, ${Math.min(0.24, sim.flashAlpha * 0.24).toFixed(2)})`;
    ctx.fillRect(-12, 26, MONARCH_W + 24, MONARCH_H - 14);
  }

  // Beat 2: [!] SHADOW EXTRACTION callout & bold "A R I S E" slam (positioned cleanly clear of lightning pillar)
  if (sim.ariseTimer > 0.35 && sim.ariseTimer <= 2.02) {
    const bw = 114;
    const bx = Math.round(Math.max(12, Math.min(MONARCH_W - bw - 12, sim.pillarX - bw - 12)));
    const by = 36;
    ctx.fillStyle = "#080710";
    ctx.fillRect(bx, by, bw, 32);
    ctx.fillStyle = "#3df2ff";
    ctx.fillRect(bx + 1, by + 1, bw - 2, 30);
    ctx.fillStyle = "rgba(10, 18, 38, 0.94)";
    ctx.fillRect(bx + 2, by + 2, bw - 4, 28);
    drawPixelText(ctx, "[!] SHADOW EXTRACTION", bx + bw / 2, by + 6, "#3df2ff", "center", "#080710");
    drawPixelText(ctx, "A  R  I  S  E", bx + bw / 2, by + 18, "#f4f1fb", "center", "#9d4edd");
  }

  // Floating popups (+1 SHADOW / RANK UP! / SOVEREIGN +N!)
  for (const pop of sim.popups) {
    drawPixelText(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, "center", "#080710");
  }

  // 100% Finale holographic golden-trimmed [SYSTEM] QUEST CLEAR - LEVEL UP!
  if (status.tier === "complete" && sim.finaleTimer <= 1.45) {
    const label = "[SYSTEM] QUEST CLEAR - LEVEL UP!";
    const bw = measurePixelText(label) + 18;
    const bx = Math.round((MONARCH_W - bw) / 2);
    const by = 34;
    ctx.fillStyle = "#080710";
    ctx.fillRect(bx, by, bw, 16);
    ctx.fillStyle = "#ffd24c";
    ctx.fillRect(bx + 1, by + 1, bw - 2, 14);
    ctx.fillStyle = "rgba(12, 14, 30, 0.92)";
    ctx.fillRect(bx + 2, by + 2, bw - 4, 12);
    drawPixelText(ctx, label, MONARCH_W / 2, by + 5, "#ffd24c", "center", "#080710");
  }
}

function drawSystemHud(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  reducedMotion: boolean,
) {
  const isRed = status.redGate;
  const accent = status.tier === "complete" ? "#ffd24c" : isRed ? "#ff2e54" : "#3df2ff";

  // Translucent holographic System header bar
  ctx.fillStyle = "rgba(7, 10, 22, 0.84)";
  ctx.fillRect(0, 0, MONARCH_W, 27);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 26, MONARCH_W, 1);

  // Portrait frame (Hunter at 0% -> Sovereign Monarch once awakened)
  ctx.fillStyle = "#080710";
  ctx.fillRect(4, 4, 18, 18);
  ctx.fillStyle = accent;
  ctx.fillRect(5, 5, 16, 16);
  ctx.fillStyle = "#0e1021";
  ctx.fillRect(6, 6, 14, 14);
  const portrait = status.tier === "dormant" ? HUNTER_PORTRAIT : MONARCH_PORTRAIT;
  drawMonarchSprite(ctx, portrait, 13, 20, { scale: 1 });

  // Rank label + SHADOWS: N/5 (Red Gate pulses bright/deep crimson, never hides!)
  const rankLabel = `RANK ${status.rank}`;
  drawPixelText(ctx, rankLabel, 26, 5, accent, "left", "#080710");
  if (isRed) {
    const pulseHi = reducedMotion || Math.sin(sim.elapsed * 8) >= 0;
    drawPixelText(ctx, "[! PENALTY ZONE !]", 134, 5, pulseHi ? "#ff6b7a" : "#c71f37", "center", "#080710");
  } else {
    drawPixelText(ctx, `SHADOWS: ${status.unlockedGenerals}/5`, 222, 5, "#f4f1fb", "right", "#080710");
  }

  // Mana progress bar (x = 26..222, y = 14..21)
  const bx = 26;
  const by = 14;
  const bw = 196;
  const bh = 7;
  ctx.fillStyle = "#080710";
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = "#14182e";
  ctx.fillRect(bx, by, bw, bh);
  const fillW = Math.round(bw * Math.max(0, Math.min(1, sim.progressVis)));
  if (fillW > 0) {
    ctx.fillStyle = status.tier === "complete" ? "#ffd24c" : isRed ? "#d93848" : "#9d4edd";
    ctx.fillRect(bx, by, fillW, bh);
    ctx.fillStyle = status.tier === "complete" ? "#fff0a6" : isRed ? "#ff5c6c" : "#3df2ff";
    ctx.fillRect(bx, by, fillW, 2);
  }

  // Right soul-crest diamond cluster (5 glowing diamonds)
  ctx.fillStyle = "#080710";
  ctx.fillRect(228, 4, 67, 18);
  ctx.fillStyle = accent;
  ctx.fillRect(229, 5, 65, 16);
  ctx.fillStyle = "#0d1124";
  ctx.fillRect(230, 6, 63, 14);
  for (let i = 0; i < 5; i++) {
    const dx = 238 + i * 11;
    const dy = 13;
    const active = i < status.unlockedGenerals;
    const col = active ? (status.tier === "complete" ? "#ffd24c" : i === 4 ? "#e0aaff" : "#3df2ff") : "#232842";
    ctx.fillStyle = "#080710";
    ctx.fillRect(dx - 3, dy - 1, 7, 3);
    ctx.fillRect(dx - 1, dy - 3, 3, 7);
    ctx.fillStyle = col;
    ctx.fillRect(dx - 2, dy, 5, 1);
    ctx.fillRect(dx - 1, dy - 1, 3, 3);
    ctx.fillRect(dx, dy - 2, 1, 5);
  }
}

/** Renders a full 300x200 Shadow Monarch frame onto `ctx`. */
export function renderShadowMonarchFrame(
  ctx: CanvasRenderingContext2D,
  sim: MonarchSimState,
  status: MonarchStatus,
  options?: { reducedMotion?: boolean },
): void {
  const reducedMotion = !!options?.reducedMotion;
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  if (!reducedMotion && sim.shakeMag > 0.25) {
    const sx = Math.round(Math.sin(sim.elapsed * 68) * sim.shakeMag);
    const sy = Math.round(Math.cos(sim.elapsed * 82) * sim.shakeMag * 0.65);
    ctx.translate(sx, sy);
  }

  ctx.fillStyle = "#07070e";
  ctx.fillRect(-10, -10, MONARCH_W + 20, MONARCH_H + 20);

  drawCavernBackdrop(ctx, sim, status, reducedMotion);
  drawDungeonGate(ctx, sim, status, reducedMotion);
  drawBossStatue(ctx, sim, status, reducedMotion);
  drawWetFloorAndReflections(ctx, sim, status, reducedMotion);
  drawSquadAndMonarch(ctx, sim, status, reducedMotion);
  drawCombatVfxAndCutscenes(ctx, sim, status, reducedMotion);
  ctx.restore();

  drawSystemHud(ctx, sim, status, reducedMotion);
}

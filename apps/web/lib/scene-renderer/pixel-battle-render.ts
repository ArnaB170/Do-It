/**
 * Pure 300x200 Canvas 2D pixel-art renderer for the "Naruto vs Pain" battle theme.
 * Zero blurry scaling: all coordinates snap to integer logical pixels.
 */
import {
  BATTLE_H,
  BATTLE_W,
  GROUND_Y,
  battleSpeechText,
  type BattleHealth,
  type BattleSimState,
  type FighterSide,
} from "./pixel-battle-logic";
import {
  NARUTO_PORTRAIT,
  NARUTO_SPRITES,
  PAIN_PORTRAIT,
  PAIN_SPRITES,
  drawPixelText,
  drawSprite,
  measurePixelText,
  wrapPixelText,
} from "./pixel-battle-sprites";

function ditherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  c1: string,
  c2: string,
) {
  ctx.fillStyle = c1;
  ctx.fillRect(0, yStart, BATTLE_W, height);
  ctx.fillStyle = c2;
  for (let y = yStart; y < yStart + height; y++) {
    const startX = y & 1;
    for (let x = startX; x < BATTLE_W; x += 2) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawPixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  const rr = r * r;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(Math.max(0, rr - dy * dy)));
    ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
  }
}

function drawSkyAndStage(
  ctx: CanvasRenderingContext2D,
  sim: BattleSimState,
  health: BattleHealth,
  reducedMotion: boolean,
) {
  const storm = health.dominant === "pain" || health.outcome === "pain-wins";
  const t = reducedMotion ? 0 : sim.elapsed;

  // 1. Smooth 16-bit 1x1 dithered sky gradient
  if (!storm) {
    ctx.fillStyle = "#19152c";
    ctx.fillRect(0, 0, BATTLE_W, 46);
    ditherBand(ctx, 46, 12, "#19152c", "#2c2047");
    ctx.fillStyle = "#2c2047";
    ctx.fillRect(0, 58, BATTLE_W, 24);
    ditherBand(ctx, 82, 12, "#2c2047", "#5a3254");
    ctx.fillStyle = "#5a3254";
    ctx.fillRect(0, 94, BATTLE_W, 22);
    ditherBand(ctx, 116, 10, "#5a3254", "#a8524e");
    ctx.fillStyle = "#a8524e";
    ctx.fillRect(0, 126, BATTLE_W, 26);

    // Crisp stepped-pixel sunset orb near left horizon
    drawPixelCircle(ctx, 78, 124, 21, "#c4634b");
    drawPixelCircle(ctx, 78, 124, 15, "#e88b4f");
    drawPixelCircle(ctx, 78, 124, 10, "#ffcf70");

    // Subtle twilight stars in upper sky
    const stars = [
      [24, 33], [58, 41], [94, 31], [134, 37], [176, 32], [214, 39],
      [252, 34], [282, 43], [42, 54], [116, 52], [198, 56], [268, 58],
    ];
    for (let i = 0; i < stars.length; i++) {
      const [sx, sy] = stars[i];
      const twinkle = reducedMotion || (Math.floor(t * 2 + i) % 3) !== 0;
      ctx.fillStyle = twinkle ? "#cbbcf0" : "#6c5d99";
      ctx.fillRect(sx, sy, 1, 1);
    }
  } else {
    ctx.fillStyle = "#0e0c1a";
    ctx.fillRect(0, 0, BATTLE_W, 48);
    ditherBand(ctx, 48, 14, "#0e0c1a", "#191532");
    ctx.fillStyle = "#191532";
    ctx.fillRect(0, 62, BATTLE_W, 28);
    ditherBand(ctx, 90, 14, "#191532", "#2b1f4a");
    ctx.fillStyle = "#2b1f4a";
    ctx.fillRect(0, 104, BATTLE_W, 48);

    // Stepped-pixel Amegakure full moon with craters
    drawPixelCircle(ctx, 228, 56, 13, "#493678");
    drawPixelCircle(ctx, 228, 56, 11, "#cfc3f0");
    drawPixelCircle(ctx, 227, 55, 8, "#efeaff");
    ctx.fillStyle = "#b3a3db";
    ctx.fillRect(230, 52, 3, 2);
    ctx.fillRect(223, 58, 2, 3);
    ctx.fillRect(228, 61, 2, 2);
  }

  // Brief lightning glint during Pain dominance / finale
  if (storm && !reducedMotion) {
    const cycle = t % 6.2;
    if (cycle < 0.09 || (cycle > 0.16 && cycle < 0.22)) {
      ctx.fillStyle = "rgba(201, 166, 255, 0.20)";
      ctx.fillRect(0, 24, BATTLE_W, 124);
    }
  }

  // 2. Parallax drifting pixel clouds
  const cloudFar = storm ? "#231b3d" : "#4b3159";
  const cloudLit = storm ? "#3d2f63" : "#b56468";
  const shift1 = Math.round((t * 4) % (BATTLE_W + 80));
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 92 - shift1 + BATTLE_W + 80) % (BATTLE_W + 80)) - 40;
    const cy = 44 + (i % 2) * 18;
    ctx.fillStyle = cloudFar;
    ctx.fillRect(cx, cy + 4, 42, 6);
    ctx.fillRect(cx + 6, cy + 2, 30, 3);
    ctx.fillRect(cx + 12, cy, 16, 3);
    ctx.fillStyle = cloudLit;
    ctx.fillRect(cx + 13, cy + 1, 14, 1);
    ctx.fillRect(cx + 8, cy + 3, 18, 1);
  }

  // 3. Stepped Konoha cliff peaks & tapered Amegakure spires
  const rimFar = storm ? "#171229" : "#301f3d";
  const rimNear = storm ? "#221a3b" : "#3f2a4f";
  ctx.fillStyle = rimFar;
  // Left Konoha ridge silhouette
  for (let step = 0; step < 6; step++) {
    ctx.fillRect(0, 118 + step * 5, 42 + step * 8, 6);
  }
  // Center distant peaks
  ctx.fillRect(108, 134, 82, 16);
  ctx.fillRect(122, 126, 26, 12);
  ctx.fillRect(128, 120, 12, 8);
  ctx.fillRect(158, 128, 22, 10);
  // Right Amegakure steel spire & pipes
  ctx.fillRect(216, 126, 84, 24);
  ctx.fillRect(240, 102, 22, 26);
  ctx.fillRect(244, 92, 14, 12);
  ctx.fillRect(248, 82, 6, 12);
  ctx.fillRect(250, 74, 2, 9);
  ctx.fillRect(270, 106, 16, 22);
  ctx.fillRect(274, 96, 8, 12);

  // Subtle tower beacons
  ctx.fillStyle = storm ? "#9b6eff" : "#f4b41b";
  ctx.fillRect(250, 86, 2, 2);
  ctx.fillRect(277, 101, 2, 2);
  ctx.fillRect(22, 126, 2, 2);

  // Foreground crater rocks rim
  ctx.fillStyle = rimNear;
  ctx.fillRect(0, 138, 44, 12);
  ctx.fillRect(0, 134, 24, 6);
  ctx.fillRect(254, 136, 46, 14);
  ctx.fillRect(268, 132, 32, 6);
  ctx.fillStyle = storm ? "#352954" : "#613f66";
  ctx.fillRect(0, 134, 24, 1);
  ctx.fillRect(24, 138, 20, 1);
  ctx.fillRect(268, 132, 32, 1);
  ctx.fillRect(254, 136, 14, 1);

  // 4. Crater battleground floor (y = 148..199)
  ctx.fillStyle = "#2b2238";
  ctx.fillRect(0, 148, BATTLE_W, BATTLE_H - 148);
  // Top floor highlight edge
  ctx.fillStyle = storm ? "#4b3b66" : "#704d66";
  ctx.fillRect(0, 148, BATTLE_W, 2);
  ctx.fillStyle = "#3a2d4a";
  ctx.fillRect(0, 150, BATTLE_W, 10);

  // Cracked crater strata & scattered rubble stones
  ctx.fillStyle = "#1e1729";
  ctx.fillRect(0, 174, BATTLE_W, 26);
  ctx.fillRect(34, 156, 26, 2);
  ctx.fillRect(118, 162, 54, 2);
  ctx.fillRect(216, 157, 32, 2);
  ctx.fillRect(58, 168, 18, 2);
  ctx.fillRect(170, 170, 44, 2);
  // Pixel stone debris on the ground
  const rocks = [
    [20, 158, 5, 3],
    [72, 178, 7, 3],
    [138, 184, 8, 4],
    [202, 166, 4, 2],
    [264, 179, 6, 3],
    [104, 153, 4, 2],
  ];
  for (const [rx, ry, rw, rh] of rocks) {
    ctx.fillStyle = "#4d3d5e";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = "#171122";
    ctx.fillRect(rx, ry + rh, rw, 1);
  }

  // Victory glow rays or storm rain overlay on backdrop
  if (health.outcome === "naruto-wins" && !reducedMotion) {
    ctx.fillStyle = "rgba(255, 224, 115, 0.08)";
    ctx.fillRect(72, 24, 26, 126);
    ctx.fillRect(126, 24, 34, 126);
  } else if (storm && !reducedMotion) {
    ctx.fillStyle = "#6c7eb0";
    for (let i = 0; i < 24; i++) {
      const rx = Math.floor(((i * 37 + t * 55) % (BATTLE_W + 40)) - 20);
      const ry = Math.floor(28 + ((i * 53 + t * 190) % 140));
      ctx.fillRect(rx, ry, 1, 5);
      ctx.fillRect(rx - 1, ry + 5, 1, 3);
    }
  }
}

function drawVfx(ctx: CanvasRenderingContext2D, sim: BattleSimState, reducedMotion: boolean) {
  // Shockwaves (crisp dense pixel rings)
  if (sim.shockwaveProgress > 0 && sim.shockwaveProgress < 1) {
    const p = sim.shockwaveProgress;
    const rad = Math.round(8 + p * 82);
    const steps = 72;
    const outerCol = sim.shockwaveColor === "purple" ? "#c9a6ff" : "#55d8ff";
    const innerCol = "#ffffff";
    ctx.fillStyle = outerCol;
    for (let i = 0; i < steps; i++) {
      const ang = (Math.PI * 2 * i) / steps;
      const sx = Math.round(sim.shockwaveX + Math.cos(ang) * rad);
      const sy = Math.round(sim.shockwaveY + Math.sin(ang) * rad * 0.72);
      ctx.fillRect(sx, sy, 2, 2);
      if (rad > 14 && i % 2 === 0) {
        ctx.fillStyle = innerCol;
        const ix = Math.round(sim.shockwaveX + Math.cos(ang) * (rad - 2));
        const iy = Math.round(sim.shockwaveY + Math.sin(ang) * (rad - 2) * 0.72);
        ctx.fillRect(ix, iy, 1, 1);
        ctx.fillStyle = outerCol;
      }
    }
  }

  // Rasengan orb on Naruto's palm
  if (sim.rasenganCharge > 0.05) {
    const r = Math.max(2, Math.round(5 * sim.rasenganCharge));
    const rx = Math.round(sim.rasenganX);
    const ry = Math.round(sim.rasenganY);
    ctx.fillStyle = "#22a8e6";
    ctx.fillRect(rx - r, ry - r + 1, r * 2, r * 2 - 2);
    ctx.fillRect(rx - r + 1, ry - r, r * 2 - 2, r * 2);
    ctx.fillStyle = "#55d8ff";
    ctx.fillRect(rx - r + 1, ry - r + 1, r * 2 - 2, r * 2 - 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(rx - 2, ry - 2, 4, 4);

    if (!reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const a = sim.elapsed * 16 + (Math.PI * i) / 2;
        const ox = rx + Math.round(Math.cos(a) * (r + 2));
        const oy = ry + Math.round(Math.sin(a) * (r + 2));
        ctx.fillStyle = i % 2 === 0 ? "#c7f8ff" : "#55d8ff";
        ctx.fillRect(ox, oy, 2, 2);
      }
    }
  }

  // Active projectiles (Pain chakra rods / Naruto Rasenshuriken!)
  for (const pr of sim.projectiles) {
    const px = Math.round(pr.x);
    const py = Math.round(pr.y);
    if (pr.kind === "rod") {
      ctx.fillStyle = "#14101c";
      ctx.fillRect(px - 6, py - 1, 12, 2);
      ctx.fillStyle = "#c9a6ff";
      ctx.fillRect(px - 6, py, 3, 1);
    } else if (pr.kind === "rasenshuriken") {
      const spin = sim.elapsed * 26;
      // 4 sharp cyan wind blades
      for (let i = 0; i < 4; i++) {
        const a = spin + (Math.PI * i) / 2;
        for (let dist = 4; dist <= 13; dist += 2) {
          const bx = px + Math.round(Math.cos(a) * dist);
          const by = py + Math.round(Math.sin(a) * dist);
          ctx.fillStyle = dist > 9 ? "#b8f5ff" : "#55d8ff";
          ctx.fillRect(bx - 1, by - 1, 3, 3);
        }
      }
      // Bright glowing sphere core
      ctx.fillStyle = "#55d8ff";
      ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px - 3, py - 3, 6, 6);
    }
  }

  // Clash impact starburst
  if (sim.clashTimer > 0) {
    const cx = Math.round(sim.clashX);
    const cy = Math.round(sim.clashY);
    const len = sim.clashTimer > 0.25 ? 16 : 11;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - len, cy - 1, len * 2, 2);
    ctx.fillRect(cx - 1, cy - len, 2, len * 2);
    ctx.fillStyle = "#ffe866";
    for (let d = -len + 3; d <= len - 3; d += 2) {
      ctx.fillRect(cx + d, cy + d, 2, 2);
      ctx.fillRect(cx + d, cy - d, 2, 2);
    }
  }

  // Pixel particles (sparks, dust, embers)
  for (const pt of sim.particles) {
    const a = 1 - pt.life / pt.maxLife;
    if (a <= 0.1) continue;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  // Floating pixel damage/move popups
  for (const pop of sim.popups) {
    drawPixelText(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, "center", "#14101c");
  }
}

function drawFighters(ctx: CanvasRenderingContext2D, sim: BattleSimState, reducedMotion: boolean) {
  const bobTail = !reducedMotion && Math.sin(sim.elapsed * 10) > 0 ? 1 : 0;

  // Ground shadows directly under fighters
  ctx.fillStyle = "rgba(12, 8, 22, 0.55)";
  const drawShadow = (x: number, y: number, w: number) => {
    const lift = Math.max(0, GROUND_Y - y);
    const sw = Math.max(10, Math.round(w - lift * 0.25));
    ctx.fillRect(Math.round(x - sw / 2), GROUND_Y - 1, sw, 3);
  };
  drawShadow(sim.narutoX, sim.narutoY, sim.narutoPose === "down" ? 26 : 18);
  drawShadow(sim.painX, sim.painY, sim.painPose === "down" ? 26 : 20);

  // Dash motion afterimages
  for (const aft of sim.afterimages) {
    const sp = aft.side === "naruto"
      ? NARUTO_SPRITES[aft.pose as keyof typeof NARUTO_SPRITES] ?? NARUTO_SPRITES.dash
      : PAIN_SPRITES[aft.pose as keyof typeof PAIN_SPRITES] ?? PAIN_SPRITES.advance;
    drawSprite(ctx, sp, aft.x, aft.y, { alpha: Math.max(0.15, aft.alpha * 0.55) });
  }

  // Fluttering headband tails behind Naruto when upright
  if (sim.narutoPose !== "down") {
    ctx.fillStyle = "#202538";
    ctx.fillRect(Math.round(sim.narutoX - 11), Math.round(sim.narutoY - 26 + bobTail), 4, 2);
    ctx.fillRect(Math.round(sim.narutoX - 14), Math.round(sim.narutoY - 25 - bobTail), 3, 2);
  }

  // Signature chakra / Rinnegan aura during specials & finales
  if (!reducedMotion && (sim.mode === "naruto-special" || sim.mode === "naruto-victory-loop")) {
    const cx = Math.round(sim.narutoX);
    const cy = Math.round(sim.narutoY - 17);
    const col = sim.mode === "naruto-special" ? "rgba(85, 216, 255, 0.28)" : "rgba(255, 232, 102, 0.24)";
    ctx.fillStyle = col;
    ctx.fillRect(cx - 13, cy - 12, 26, 24);
    ctx.fillRect(cx - 15, cy - 8, 30, 16);
  }
  if (!reducedMotion && (sim.mode === "pain-finale" || sim.mode === "pain-victory-loop")) {
    const px = Math.round(sim.painX);
    const py = Math.round(sim.painY - 17);
    ctx.fillStyle = "rgba(185, 132, 255, 0.24)";
    ctx.fillRect(px - 15, py - 14, 30, 28);
    ctx.fillRect(px - 17, py - 9, 34, 18);
  }

  // Draw Pain (back or behind strike) then Naruto (foreground hero) or winner on top
  const painSprite = PAIN_SPRITES[sim.painPose];
  const narutoSprite = NARUTO_SPRITES[sim.narutoPose];
  drawSprite(ctx, painSprite, sim.painX, sim.painY, {
    flashWhite: sim.painFlash > 0.65,
  });
  drawSprite(ctx, narutoSprite, sim.narutoX, sim.narutoY, {
    flashWhite: sim.narutoFlash > 0.65,
  });
}

function drawArcadeBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  hp: number,
  trailHp: number,
  align: "left" | "right",
  fillColor: string,
  hiColor: string,
  lowPulse: boolean,
) {
  // Beveled arcade frame
  ctx.fillStyle = "#14101c";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = "#2a233d";
  ctx.fillRect(x, y, w, h);

  const clampedHp = Math.max(0, Math.min(100, hp));
  const clampedTrail = Math.max(clampedHp, Math.min(100, trailHp));
  const hpW = Math.round((w * clampedHp) / 100);
  const trailW = Math.round((w * clampedTrail) / 100);

  if (trailW > hpW) {
    ctx.fillStyle = "#fff1b8";
    const tx = align === "left" ? x + hpW : x + w - trailW;
    ctx.fillRect(tx, y, trailW - hpW, h);
  }
  if (hpW > 0) {
    const fx = align === "left" ? x : x + w - hpW;
    ctx.fillStyle = lowPulse ? "#ff5252" : fillColor;
    ctx.fillRect(fx, y, hpW, h);
    ctx.fillStyle = lowPulse ? "#ffb8b8" : hiColor;
    ctx.fillRect(fx, y, hpW, 2);
  }

  // 4 clean 25% notched divider ticks inside border
  ctx.fillStyle = "rgba(20, 16, 28, 0.45)";
  for (let i = 1; i <= 3; i++) {
    ctx.fillRect(x + Math.round((w * i) / 4), y + 1, 1, h - 2);
  }
}

function drawHud(ctx: CanvasRenderingContext2D, sim: BattleSimState, health: BattleHealth, reducedMotion: boolean) {
  // Subtle dark gradient backdrop behind top HUD for readability
  ctx.fillStyle = "rgba(14, 11, 24, 0.72)";
  ctx.fillRect(0, 0, BATTLE_W, 27);
  ctx.fillStyle = "#2d2445";
  ctx.fillRect(0, 26, BATTLE_W, 1);

  // Naruto Portrait Frame (left)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(4, 4, 18, 18);
  ctx.fillStyle = "#ff9c38";
  ctx.fillRect(5, 5, 16, 16);
  ctx.fillStyle = "#241d36";
  ctx.fillRect(6, 6, 14, 14);
  drawSprite(ctx, NARUTO_PORTRAIT, 13, 20);

  // Pain Portrait Frame (right)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(BATTLE_W - 22, 4, 18, 18);
  ctx.fillStyle = "#cc1f30";
  ctx.fillRect(BATTLE_W - 21, 5, 16, 16);
  ctx.fillStyle = "#241d36";
  ctx.fillRect(BATTLE_W - 20, 6, 14, 14);
  drawSprite(ctx, PAIN_PORTRAIT, BATTLE_W - 13, 20);

  // Labels & numeric HP
  drawPixelText(ctx, "NARUTO", 25, 5, "#ffe866", "left", "#14101c");
  drawPixelText(ctx, `${Math.round(health.narutoHp)}`, 132, 5, "#f7f4eb", "right", "#14101c");

  drawPixelText(ctx, "PAIN", BATTLE_W - 25, 5, "#ff7888", "right", "#14101c");
  drawPixelText(ctx, `${Math.round(health.painHp)}`, 168, 5, "#f7f4eb", "left", "#14101c");

  // HP Bars
  const lowPulseN = !reducedMotion && health.narutoHp > 0 && health.narutoHp <= 25 && Math.sin(sim.elapsed * 10) > 0;
  const lowPulseP = !reducedMotion && health.painHp > 0 && health.painHp <= 25 && Math.sin(sim.elapsed * 10) > 0;
  const nBarColor = health.narutoHp > 50 ? "#5bd158" : health.narutoHp > 25 ? "#f4b41b" : "#e84a3c";
  const nBarHi = health.narutoHp > 50 ? "#a9f79c" : health.narutoHp > 25 ? "#ffe866" : "#ff998a";

  drawArcadeBar(ctx, 25, 13, 107, 8, sim.narutoHpVis, sim.narutoTrailHp, "left", nBarColor, nBarHi, lowPulseN);
  drawArcadeBar(ctx, 168, 13, 107, 8, sim.painHpVis, sim.painTrailHp, "right", "#cc1f30", "#ff6b7a", lowPulseP);

  // Center VS Emblem
  ctx.fillStyle = "#14101c";
  ctx.fillRect(140, 6, 20, 15);
  ctx.fillStyle = "#f4b41b";
  ctx.fillRect(141, 7, 18, 13);
  ctx.fillStyle = "#3a1b2d";
  ctx.fillRect(142, 8, 16, 11);
  drawPixelText(ctx, "VS", 150, 11, "#ffe866", "center", "#14101c");
}

function drawSpeechBubble(ctx: CanvasRenderingContext2D, sim: BattleSimState, health: BattleHealth) {
  // Keep speech bubble unobstructed during key impact frames
  if (sim.mode === "naruto-special" && sim.modeTime > 0.25 && sim.modeTime < 0.72) return;
  if ((sim.mode === "naruto-finale" || sim.mode === "pain-finale") && sim.modeTime < 1.25) return;

  const text = battleSpeechText(health);
  const lines = wrapPixelText(text, 128);
  const lineW = lines.reduce((m, l) => Math.max(m, measurePixelText(l)), 0);
  const bw = Math.max(46, lineW + 12);
  const bh = lines.length * 7 + 7;

  // Position cleanly above Naruto, clamped below top HUD & inside stage edges
  const anchorX = Math.round(sim.narutoX);
  const bx = Math.max(5, Math.min(BATTLE_W - bw - 5, Math.round(anchorX - bw / 2)));
  const minY = sim.koText ? 48 : 30;
  const targetBottom = Math.max(minY + bh, Math.round(sim.narutoY - 40));
  const by = Math.max(minY, Math.min(118 - bh, targetBottom - bh));

  const accentBar = health.outcome === "pain-wins" || (health.outcome === "ongoing" && health.narutoHp < health.painHp)
    ? "#cc1f30"
    : "#f57c20";

  // Pixel rounded rectangle bubble with 1px dark outline
  ctx.fillStyle = "#14101c";
  ctx.fillRect(bx + 1, by, bw - 2, bh);
  ctx.fillRect(bx, by + 1, bw, bh - 2);

  // Clean cream paper body
  ctx.fillStyle = "#f7f4eb";
  ctx.fillRect(bx + 2, by + 1, bw - 4, bh - 2);
  ctx.fillRect(bx + 1, by + 2, bw - 2, bh - 4);

  // Crisp left accent stripe inside bubble indicating mood
  ctx.fillStyle = accentBar;
  ctx.fillRect(bx + 2, by + 2, 2, bh - 4);

  // Bottom shadow bevel inside bubble
  ctx.fillStyle = "#d9d2c5";
  ctx.fillRect(bx + 4, by + bh - 2, bw - 6, 1);

  // Stepped pixel pointer tail aiming at Naruto's head
  const tailX = Math.max(bx + 8, Math.min(bx + bw - 10, anchorX));
  ctx.fillStyle = "#14101c";
  ctx.fillRect(tailX - 2, by + bh, 5, 2);
  ctx.fillRect(tailX - 1, by + bh + 2, 3, 2);
  ctx.fillRect(tailX, by + bh + 4, 2, 1);
  ctx.fillStyle = "#f7f4eb";
  ctx.fillRect(tailX - 1, by + bh - 1, 3, 2);
  ctx.fillRect(tailX, by + bh + 1, 2, 2);

  // Draw wrapped bitmap text inside bubble
  let ty = by + 4;
  for (const line of lines) {
    drawPixelText(ctx, line, bx + 7, ty, "#19152c", "left");
    ty += 7;
  }
}

function drawOutcomeBanner(ctx: CanvasRenderingContext2D, sim: BattleSimState, health: BattleHealth) {
  if (sim.koFlash > 0.15) {
    const a = Math.min(0.65, sim.koFlash * 0.65);
    ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
    ctx.fillRect(0, 27, BATTLE_W, BATTLE_H - 27);
  }

  const showStamp =
    sim.mode === "naruto-victory-loop" ||
    sim.mode === "pain-victory-loop" ||
    (sim.mode === "naruto-finale" && sim.modeTime >= 0.85) ||
    (sim.mode === "pain-finale" && sim.modeTime >= 0.55);

  if (!showStamp) return;

  const isKoBurst =
    (sim.mode === "naruto-finale" && sim.modeTime < 1.32) ||
    (sim.mode === "pain-finale" && sim.modeTime < 1.05);

  const label = isKoBurst
    ? "K.O.!"
    : health.outcome === "naruto-wins"
      ? "NARUTO WINS!"
      : "PAIN WINS";
  const fg = isKoBurst ? "#ffffff" : health.outcome === "naruto-wins" ? "#ffe866" : "#d9b8ff";
  const border = health.outcome === "naruto-wins" ? "#f57c20" : "#8c56d8";
  const tw = measurePixelText(label);
  const bw = tw + 16;
  const bx = Math.round((BATTLE_W - bw) / 2);
  const by = 31;

  ctx.fillStyle = "#14101c";
  ctx.fillRect(bx, by, bw, 13);
  ctx.fillStyle = border;
  ctx.fillRect(bx + 1, by + 1, bw - 2, 11);
  ctx.fillStyle = "#1b152b";
  ctx.fillRect(bx + 2, by + 2, bw - 4, 9);
  drawPixelText(ctx, label, BATTLE_W / 2, by + 4, fg, "center", "#14101c");
}

/** Renders a full 300x200 battle frame onto `ctx`. */
export function renderPixelBattleFrame(
  ctx: CanvasRenderingContext2D,
  sim: BattleSimState,
  health: BattleHealth,
  options?: { reducedMotion?: boolean },
): void {
  const reducedMotion = !!options?.reducedMotion;
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  // Integer-pixel screen shake on impact
  if (!reducedMotion && sim.shakeMag > 0.25) {
    const sx = Math.round(Math.sin(sim.elapsed * 65) * sim.shakeMag);
    const sy = Math.round(Math.cos(sim.elapsed * 80) * sim.shakeMag * 0.7);
    ctx.translate(sx, sy);
  }

  ctx.fillStyle = "#12101d";
  ctx.fillRect(-10, -10, BATTLE_W + 20, BATTLE_H + 20);

  drawSkyAndStage(ctx, sim, health, reducedMotion);
  drawFighters(ctx, sim, reducedMotion);
  drawVfx(ctx, sim, reducedMotion);
  ctx.restore();

  // HUD, victory stamp, and speech bubble remain rock-solid during screen shake
  drawHud(ctx, sim, health, reducedMotion);
  drawOutcomeBanner(ctx, sim, health);
  drawSpeechBubble(ctx, sim, health);
}

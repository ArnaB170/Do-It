/**
 * Pure 300x200 Canvas 2D pixel-art renderer for the "Zoro's Workout" theme:
 * Thousand Sunny ship deck overlooking the Grand Line, escalating 16-bit workouts
 * (Zoro drawn at crisp integer scale=2), massive iron barbells, 3-katana sword rack
 * (Wado Ichimonji, Sandai Kitetsu, Enma), stepped Haki aura & lightning,
 * arcade intensity HUD, and Zoro's crisp pixel speech bubble.
 */
import {
  ZORO_CENTER_X,
  ZORO_GROUND_Y,
  ZORO_H,
  ZORO_W,
  zoroSpeechText,
  type ZoroSimState,
  type ZoroStatus,
} from "./zoro-workout-logic";
import {
  ZORO_BANDANA_PORTRAIT,
  ZORO_PORTRAIT,
  ZORO_SPRITES,
  drawZoroSprite,
} from "./zoro-workout-sprites";
import { drawPixelText, measurePixelText, wrapPixelText } from "./pixel-battle-sprites";

function ditherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  c1: string,
  c2: string,
) {
  ctx.fillStyle = c1;
  ctx.fillRect(0, yStart, ZORO_W, height);
  ctx.fillStyle = c2;
  for (let y = yStart; y < yStart + height; y++) {
    const startX = y & 1;
    for (let x = startX; x < ZORO_W; x += 2) {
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

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
) {
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const ratio = 1 - (dy * dy) / (ry * ry);
    if (ratio < 0) continue;
    const span = Math.floor(rx * Math.sqrt(ratio));
    ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
  }
}

function drawSkyAndOcean(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  reducedMotion: boolean,
) {
  const t = reducedMotion ? 0 : sim.elapsed;
  const tier = status.tier;

  // 1. Mood-reactive 1x1 dithered sky
  if (tier === "sleeping") {
    ctx.fillStyle = "#1c4a78";
    ctx.fillRect(0, 0, ZORO_W, 46);
    ditherBand(ctx, 46, 12, "#1c4a78", "#357cb5");
    ctx.fillStyle = "#357cb5";
    ctx.fillRect(0, 58, ZORO_W, 24);
    ditherBand(ctx, 82, 12, "#357cb5", "#6dbde0");
    ctx.fillStyle = "#6dbde0";
    ctx.fillRect(0, 94, ZORO_W, 18);

    drawPixelCircle(ctx, 250, 52, 14, "#ffe894");
    drawPixelCircle(ctx, 250, 52, 10, "#fff8cc");
  } else if (tier === "warmup" || tier === "heavy") {
    ctx.fillStyle = "#26234a";
    ctx.fillRect(0, 0, ZORO_W, 42);
    ditherBand(ctx, 42, 12, "#26234a", "#5f3758");
    ctx.fillStyle = "#5f3758";
    ctx.fillRect(0, 54, ZORO_W, 22);
    ditherBand(ctx, 76, 12, "#5f3758", "#b85c48");
    ctx.fillStyle = "#b85c48";
    ctx.fillRect(0, 88, ZORO_W, 24);

    drawPixelCircle(ctx, 242, 98, 20, "#e88b4f");
    drawPixelCircle(ctx, 242, 98, 14, "#ffd261");
  } else if (tier === "overdrive") {
    ctx.fillStyle = "#0b1719";
    ctx.fillRect(0, 0, ZORO_W, 44);
    ditherBand(ctx, 44, 12, "#0b1719", "#133328");
    ctx.fillStyle = "#133328";
    ctx.fillRect(0, 56, ZORO_W, 24);
    ditherBand(ctx, 80, 12, "#133328", "#235e40");
    ctx.fillStyle = "#235e40";
    ctx.fillRect(0, 92, ZORO_W, 20);

    // Ominous green-tinted full moon positioned cleanly clear of speech bubble
    drawPixelCircle(ctx, 252, 54, 13, "#2d7849");
    drawPixelCircle(ctx, 252, 54, 10, "#b9f5bd");
    drawPixelCircle(ctx, 251, 53, 7, "#ebffed");
  } else if (tier === "complete") {
    ctx.fillStyle = "#143038";
    ctx.fillRect(0, 0, ZORO_W, 44);
    ditherBand(ctx, 44, 12, "#143038", "#256654");
    ctx.fillStyle = "#256654";
    ctx.fillRect(0, 56, ZORO_W, 24);
    ditherBand(ctx, 80, 12, "#256654", "#b5a64e");
    ctx.fillStyle = "#b5a64e";
    ctx.fillRect(0, 92, ZORO_W, 20);

    // Heroic golden sunrise centered behind Zoro's silhouette
    drawPixelCircle(ctx, ZORO_CENTER_X, 102, 24, "#e8d26b");
    drawPixelCircle(ctx, ZORO_CENTER_X, 102, 17, "#fff4b0");
    if (!reducedMotion) {
      ctx.fillStyle = "rgba(124, 240, 131, 0.09)";
      ctx.fillRect(88, 27, 26, 121);
      ctx.fillRect(184, 27, 28, 121);
    }
  } else {
    // overdue storm sky
    ctx.fillStyle = "#101724";
    ctx.fillRect(0, 0, ZORO_W, 48);
    ditherBand(ctx, 48, 14, "#101724", "#1b283f");
    ctx.fillStyle = "#1b283f";
    ctx.fillRect(0, 62, ZORO_W, 28);
    ditherBand(ctx, 90, 12, "#1b283f", "#2e415e");
    ctx.fillStyle = "#2e415e";
    ctx.fillRect(0, 102, ZORO_W, 10);
  }

  // Drifting pixel clouds
  const cloudBody =
    tier === "overdrive"
      ? "#1e4234"
      : tier === "overdue"
        ? "#26344c"
        : tier === "sleeping"
          ? "#ebf6ff"
          : "#875360";
  const cloudTop =
    tier === "overdrive"
      ? "#45a365"
      : tier === "overdue"
        ? "#405270"
        : tier === "sleeping"
          ? "#ffffff"
          : "#e3a674";
  const shift = Math.round((t * 3.5) % (ZORO_W + 70));
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 88 - shift + ZORO_W + 70) % (ZORO_W + 70)) - 35;
    const cy = 62 + (i % 2) * 16;
    ctx.fillStyle = cloudBody;
    ctx.fillRect(cx, cy + 4, 38, 6);
    ctx.fillRect(cx + 6, cy + 1, 24, 4);
    ctx.fillStyle = cloudTop;
    ctx.fillRect(cx + 8, cy + 1, 18, 2);
  }

  // 2. Animated Grand Line Ocean Horizon (y = 108..134)
  const seaDeep =
    tier === "overdrive"
      ? "#0e2924"
      : tier === "overdue"
        ? "#142033"
        : tier === "warmup" || tier === "heavy"
          ? "#28395e"
          : "#15517a";
  const seaMid =
    tier === "overdrive"
      ? "#1b4d3e"
      : tier === "overdue"
        ? "#20334d"
        : tier === "warmup" || tier === "heavy"
          ? "#4c4a6b"
          : "#247ba3";
  const waveCrest =
    tier === "overdrive"
      ? "#7cf083"
      : tier === "complete"
        ? "#fff0a6"
        : tier === "warmup" || tier === "heavy"
          ? "#ffba61"
          : "#9fe3ff";

  ctx.fillStyle = seaDeep;
  ctx.fillRect(0, 108, ZORO_W, 12);
  ctx.fillStyle = seaMid;
  ctx.fillRect(0, 120, ZORO_W, 16);
  ctx.fillStyle = waveCrest;
  for (let i = 0; i < 16; i++) {
    const wx = Math.floor((i * 27 + t * (tier === "overdrive" ? 14 : 6)) % ZORO_W);
    const wy = 112 + (i % 4) * 5;
    ctx.fillRect(wx, wy, 5 + (i % 3) * 2, 1);
  }
}

function drawShipDeckAndProps(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  reducedMotion: boolean,
) {
  const t = reducedMotion ? 0 : sim.elapsed;

  // Ship railing (y = 130..148)
  ctx.fillStyle = "#5c3920";
  ctx.fillRect(0, 130, ZORO_W, 4);
  ctx.fillStyle = "#8a5a36";
  ctx.fillRect(0, 130, ZORO_W, 1);
  ctx.fillStyle = "#3b2312";
  ctx.fillRect(0, 134, ZORO_W, 1);
  for (let x = 14; x < ZORO_W; x += 28) {
    ctx.fillStyle = "#4d2f1a";
    ctx.fillRect(x, 134, 4, 14);
    ctx.fillStyle = "#7a4e2e";
    ctx.fillRect(x, 134, 1, 14);
  }

  // Towering Thousand Sunny wooden mast on far left (x = 50..68)
  ctx.fillStyle = "#422714";
  ctx.fillRect(48, 27, 18, 121);
  ctx.fillStyle = "#6e472b";
  ctx.fillRect(50, 27, 12, 121);
  ctx.fillStyle = "#91623e";
  ctx.fillRect(51, 27, 4, 121);
  // Coiled rope ring around mast
  ctx.fillStyle = "#cfa76b";
  ctx.fillRect(47, 126, 20, 4);
  ctx.fillRect(47, 132, 20, 3);
  ctx.fillStyle = "#8f6d3d";
  ctx.fillRect(47, 130, 20, 2);

  // Wooden deck floor (y = 148..199)
  ctx.fillStyle = "#6e472b";
  ctx.fillRect(0, 148, ZORO_W, ZORO_H - 148);
  ctx.fillStyle = "#9e6d43";
  ctx.fillRect(0, 148, ZORO_W, 2);
  ctx.fillStyle = "#54341e";
  for (let y = 158; y < ZORO_H; y += 10) {
    ctx.fillRect(0, y, ZORO_W, 1);
    for (let x = y % 20 === 0 ? 18 : 42; x < ZORO_W; x += 56) {
      ctx.fillRect(x, y - 9, 1, 10);
      ctx.fillStyle = "#2f1b0d";
      ctx.fillRect(x + 2, y - 7, 1, 1);
      ctx.fillRect(x + 2, y - 2, 1, 1);
      ctx.fillStyle = "#54341e";
    }
  }

  // Sake bottle & wooden cup beside the mast (x = 76)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(74, 158, 7, 12);
  ctx.fillStyle = "#2f4f46";
  ctx.fillRect(75, 162, 5, 7);
  ctx.fillStyle = "#f7f4eb";
  ctx.fillRect(76, 157, 3, 5);
  ctx.fillStyle = "#d9483b";
  ctx.fillRect(75, 164, 5, 2);
  // Wooden cup
  ctx.fillStyle = "#14101c";
  ctx.fillRect(84, 165, 5, 5);
  ctx.fillStyle = "#b88a58";
  ctx.fillRect(85, 166, 3, 3);

  // Spare stacked iron gym plates on far left (x = 12..42)
  const plateLevels =
    status.tier === "overdrive" || status.tier === "complete" ? 1 : status.tier === "heavy" ? 2 : 3;
  for (let i = 0; i < plateLevels; i++) {
    const py = 166 - i * 4;
    ctx.fillStyle = "#14101c";
    ctx.fillRect(14 + i * 2, py, 24 - i * 4, 4);
    ctx.fillStyle = "#485466";
    ctx.fillRect(15 + i * 2, py + 1, 22 - i * 4, 2);
    ctx.fillStyle = "#8a9ab0";
    ctx.fillRect(16 + i * 2, py + 1, 14 - i * 3, 1);
  }

  // 3-Katana Sword Rack on right side (x = 228..276)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(236, 144, 4, 26);
  ctx.fillRect(262, 144, 4, 26);
  ctx.fillRect(234, 167, 34, 4);
  ctx.fillStyle = "#472c1a";
  ctx.fillRect(237, 145, 2, 24);
  ctx.fillRect(263, 145, 2, 24);
  ctx.fillRect(235, 168, 32, 2);

  // Three iconic swords horizontally across the rack:
  const swords: [number, string, string][] = [
    [148, "#f7f4eb", "#ffd23f"], // Wado Ichimonji (white sheath, gold guard)
    [154, "#d9483b", "#ffd23f"], // Sandai Kitetsu (crimson sheath)
    [160, "#2c1f3a", "#c75cd4"], // Enma (dark violet sheath, Haki glint!)
  ];
  for (const [sy, sheath, guard] of swords) {
    ctx.fillStyle = "#14101c";
    ctx.fillRect(226, sy - 1, 48, 4);
    ctx.fillStyle = sheath;
    ctx.fillRect(227, sy, 36, 2);
    ctx.fillStyle = guard;
    ctx.fillRect(263, sy - 1, 2, 4);
    ctx.fillStyle = "#1f1d2b";
    ctx.fillRect(265, sy, 8, 2);
  }
  // Enma Conqueror's Haki glint when Zoro pushes into Overdrive / Complete!
  if ((status.tier === "overdrive" || status.tier === "complete") && !reducedMotion) {
    const pulse = Math.sin(t * 9) > 0;
    ctx.fillStyle = pulse ? "#7cf083" : "#c75cd4";
    ctx.fillRect(228, 159, 34, 1);
    ctx.fillRect(232 + Math.round((t * 16) % 28), 157, 2, 2);
  }

  // Light rain overlay when overdue
  if (status.tier === "overdue" && !reducedMotion) {
    ctx.fillStyle = "#7690b8";
    for (let i = 0; i < 20; i++) {
      const rx = Math.floor(((i * 39 + t * 48) % (ZORO_W + 30)) - 15);
      const ry = Math.floor(28 + ((i * 57 + t * 175) % 140));
      ctx.fillRect(rx, ry, 1, 5);
    }
  }
}

/** Draws massive, unmistakable 16-bit iron barbell plates synced to Zoro's hands! */
function drawBarbellOverlay(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  reducedMotion: boolean,
) {
  const pose = sim.pose;
  if (pose !== "lift0" && pose !== "lift1" && pose !== "overdrive0" && pose !== "overdrive1") {
    return;
  }
  const isOverdrive = pose === "overdrive0" || pose === "overdrive1";
  const isLockout = pose === "lift1" || pose === "overdrive1";

  // Hands y-position synced to scale=2 sprite (32x32 -> 64x64 anchored at bottomY = ZORO_GROUND_Y)
  const spriteTop = ZORO_GROUND_Y - 64;
  const barY = isLockout ? spriteTop + 8 : spriteTop + 30;
  const halfSpan = isOverdrive ? 44 : 38;
  const plateR = isOverdrive ? 15 : 12;
  const barX0 = ZORO_CENTER_X - halfSpan;
  const barX1 = ZORO_CENTER_X + halfSpan;

  // Heavy bent steel barbell shaft
  ctx.fillStyle = "#14101c";
  ctx.fillRect(barX0 - 4, barY - 2, halfSpan * 2 + 8, 5);
  ctx.fillStyle = "#6e7d94";
  ctx.fillRect(barX0 - 3, barY - 1, halfSpan * 2 + 6, 3);
  ctx.fillStyle = "#c2d2e8";
  ctx.fillRect(barX0 - 2, barY - 1, halfSpan * 2 + 4, 1);

  // Draw twin massive circular iron plates
  const pulseHaki = isOverdrive && !reducedMotion && Math.sin(sim.elapsed * 14) > 0;
  for (const side of [-1, 1]) {
    const px = ZORO_CENTER_X + side * halfSpan;
    const py = barY + (isOverdrive ? 1 : 0); // subtle heavy sag under 4 TON load!

    // Outer Haki aura ring on 4-TON plates
    if (isOverdrive) {
      drawPixelCircle(ctx, px, py, plateR + 2, pulseHaki ? "#7cf083" : "#c75cd4");
    }
    // Deep ink rim
    drawPixelCircle(ctx, px, py, plateR + 1, "#14101c");
    // Main cast-iron disc
    drawPixelCircle(ctx, px, py, plateR, "#3d4859");
    // Inner recessed bevel ring
    drawPixelCircle(ctx, px, py, plateR - 2, "#596880");
    drawPixelCircle(ctx, px, py, plateR - 5, "#2b3342");
    // Metallic top-left crescent shine
    ctx.fillStyle = "#a3b5cf";
    ctx.fillRect(px - 6, py - plateR + 2, 7, 2);
    ctx.fillRect(px - plateR + 2, py - 5, 2, 6);
    // Dark recessed iron label hub for razor-sharp weight text readability
    drawPixelCircle(ctx, px, py, 6, "#1a212e");
    // Tiny rim rivets
    ctx.fillStyle = isOverdrive ? "#7cf083" : "#97a9c2";
    ctx.fillRect(px - 1, py - plateR + 3, 2, 2);
    ctx.fillRect(px - 1, py + plateR - 4, 2, 2);
    // Weight stamp on outer plate in crisp pixel text
    if (status.tier === "overdrive") {
      drawPixelText(ctx, "2T", px, py - 2, "#7cf083", "center", "#14101c");
    } else if (status.tier === "heavy") {
      drawPixelText(ctx, "1T", px, py - 2, "#ffe866", "center", "#14101c");
    }
  }
}

/** Smooth layered stepped pixel aura (replaces boxy translucent rectangles). */
function drawHakiAura(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  reducedMotion: boolean,
) {
  if (reducedMotion || (status.tier !== "overdrive" && status.tier !== "complete" && sim.surgeTimer <= 0)) {
    return;
  }
  const cx = ZORO_CENTER_X;
  const cy = ZORO_GROUND_Y - 28;
  const wobble = Math.round(Math.sin(sim.elapsed * 12) * 2);
  const isGreen = status.tier === "overdrive" || sim.surgeTimer > 0;

  // Outer translucent stepped pixel ellipse
  ctx.save();
  ctx.globalAlpha = 0.22;
  drawPixelEllipse(ctx, cx, cy, 32 + wobble, 34, isGreen ? "#49e865" : "#ffd23f");
  ctx.globalAlpha = 0.30;
  drawPixelEllipse(ctx, cx, cy + 2, 24, 28 + Math.abs(wobble), isGreen ? "#7cf083" : "#fff09c");
  // Rising tapered aura flame plumes flanking Zoro
  const flameH = 14 + Math.round(Math.sin(sim.elapsed * 16) * 4);
  ctx.globalAlpha = 0.35;
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const fx = cx + i * 11;
    const fy = ZORO_GROUND_Y - 22 - ((Math.abs(i) + Math.floor(sim.elapsed * 10)) % 3) * 6;
    ctx.fillStyle = isGreen ? (i % 2 === 0 ? "#7cf083" : "#c75cd4") : "#ffe866";
    ctx.fillRect(fx - 2, fy - flameH, 4, flameH);
    ctx.fillRect(fx - 1, fy - flameH - 4, 2, 4);
  }
  ctx.restore();
}

function drawZoroVfx(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  reducedMotion: boolean,
) {
  const cx = ZORO_CENTER_X;
  const cy = ZORO_GROUND_Y - 30;

  // Continuous smooth stepped ground shockwave ellipse on step power-ups
  if (sim.shockwaveProgress > 0 && sim.shockwaveProgress < 1) {
    const rx = 14 + sim.shockwaveProgress * 92;
    const ry = rx * 0.24;
    const col = status.tier === "overdrive" || status.tier === "complete" ? "#7cf083" : "#ffd23f";
    const steps = 160;
    for (let i = 0; i < steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      const sx = Math.round(cx + Math.cos(a) * rx);
      const sy = Math.round(ZORO_GROUND_Y - 2 + Math.sin(a) * ry);
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, 2, 2);
      if (i % 2 === 0) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      }
    }
  }

  // Conqueror's Haki emerald & violet lightning arcs during Overdrive or step surge
  if (!reducedMotion && (status.tier === "overdrive" || sim.surgeTimer > 0)) {
    const bolts = status.tier === "overdrive" ? 4 : 3;
    for (let i = 0; i < bolts; i++) {
      const phase = Math.floor(sim.elapsed * 12 + i * 3);
      const side = i % 2 === 0 ? -1 : 1;
      const bx = cx + side * (26 + (phase % 14));
      const by = cy - 16 + ((phase * 7) % 28);
      ctx.fillStyle = i % 2 === 0 ? "#7cf083" : "#c75cd4";
      ctx.fillRect(bx, by, 2, 7);
      ctx.fillRect(bx + side * 2, by + 6, 2, 7);
      ctx.fillStyle = "#14101c";
      ctx.fillRect(bx + 1, by + 2, 1, 4);
    }
  }

  // Wake-up "!" alert icon above head
  if (sim.wakeBurstTimer > 0) {
    const bx = cx + 24;
    const by = ZORO_GROUND_Y - 66;
    ctx.fillStyle = "#14101c";
    ctx.fillRect(bx, by, 7, 13);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(bx + 1, by + 1, 5, 11);
    ctx.fillStyle = "#14101c";
    ctx.fillRect(bx + 3, by + 2, 1, 5);
    ctx.fillRect(bx + 3, by + 9, 1, 1);
  }

  // Santoryu triple diagonal slash climax on 100% completion!
  if (sim.slashTimer > 0) {
    const p = 1 - sim.slashTimer / 1.45;
    if (p < 0.72) {
      const len = Math.round(p * 190);
      for (let s = -1; s <= 1; s++) {
        const yOff = s * 16;
        for (let k = 0; k < len; k += 2) {
          const sx = 58 + k;
          const sy = Math.round(156 - k * 0.44 + yOff);
          ctx.fillStyle = s === 0 ? "#ffffff" : "#7cf083";
          ctx.fillRect(sx, sy, 3, 2);
          ctx.fillStyle = "#c75cd4";
          ctx.fillRect(sx - 1, sy + 2, 2, 1);
        }
      }
    }
  }

  // Particles
  for (const pt of sim.particles) {
    const a = 1 - pt.life / pt.maxLife;
    if (a <= 0.1) continue;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  // Floating popups (Zzz / WAKE UP! / 500 KG! / 2 TON LIFT! / 4 TON HAKI!)
  for (const pop of sim.popups) {
    drawPixelText(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, "center", "#14101c");
  }
}

function drawZoroHud(ctx: CanvasRenderingContext2D, sim: ZoroSimState, status: ZoroStatus, reducedMotion: boolean) {
  ctx.fillStyle = "rgba(14, 18, 24, 0.80)";
  ctx.fillRect(0, 0, ZORO_W, 27);
  ctx.fillStyle = "#294035";
  ctx.fillRect(0, 26, ZORO_W, 1);

  // Portrait frame (drawn via drawZoroSprite so Zoro ALWAYS has moss-green hair!)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(4, 4, 18, 18);
  ctx.fillStyle = status.bandanaOn ? "#7cf083" : "#2e8542";
  ctx.fillRect(5, 5, 16, 16);
  ctx.fillStyle = "#1b242e";
  ctx.fillRect(6, 6, 14, 14);
  drawZoroSprite(ctx, status.bandanaOn ? ZORO_BANDANA_PORTRAIT : ZORO_PORTRAIT, 13, 20, { scale: 1 });

  const tierTitle =
    status.tier === "sleeping"
      ? "SLEEPING"
      : status.tier === "warmup"
        ? "WARMUP"
        : status.tier === "heavy"
          ? "HEAVY"
          : status.tier === "overdrive"
            ? "OVERDRIVE"
            : status.tier === "complete"
              ? "MAXED OUT"
              : "TIME UP";
  const tierColor =
    status.tier === "overdrive" || status.tier === "complete"
      ? "#7cf083"
      : status.tier === "overdue"
        ? "#ff7888"
        : "#ffd23f";

  drawPixelText(ctx, "ZORO", 25, 5, "#7cf083", "left", "#14101c");
  drawPixelText(ctx, tierTitle, 64, 5, tierColor, "left", "#14101c");
  drawPixelText(ctx, `${status.intensity}%`, 234, 5, "#f7f4eb", "right", "#14101c");

  // Intensity bar (x = 25..234, y = 13..21)
  const bx = 25;
  const by = 13;
  const bw = 209;
  const bh = 8;
  ctx.fillStyle = "#14101c";
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = "#1f2a33";
  ctx.fillRect(bx, by, bw, bh);

  const fillW = Math.round((bw * Math.max(0, Math.min(100, sim.intensityVis))) / 100);
  if (fillW > 0) {
    const pulse = !reducedMotion && status.tier === "overdrive" && Math.sin(sim.elapsed * 10) > 0;
    const fillCol = pulse
      ? "#b8ffba"
      : status.tier === "overdue"
        ? "#d9483b"
        : status.tier === "heavy"
          ? "#f4b41b"
          : "#46b852";
    const hiCol = pulse
      ? "#ffffff"
      : status.tier === "overdue"
        ? "#ff998a"
        : status.tier === "heavy"
          ? "#ffe866"
          : "#8cf593";
    ctx.fillStyle = fillCol;
    ctx.fillRect(bx, by, fillW, bh);
    ctx.fillStyle = hiCol;
    ctx.fillRect(bx, by, fillW, 2);
  }
  ctx.fillStyle = "rgba(20, 16, 28, 0.45)";
  for (let i = 1; i <= 2; i++) {
    ctx.fillRect(bx + Math.round((bw * i) / 3), by + 1, 1, bh - 2);
  }

  // Right Load Badge (ZZZ / 500 KG / 2 TON / 4 TON / MAX)
  ctx.fillStyle = "#14101c";
  ctx.fillRect(240, 4, 55, 18);
  ctx.fillStyle = status.bandanaOn ? "#7cf083" : "#ffd23f";
  ctx.fillRect(241, 5, 53, 16);
  ctx.fillStyle = "#172026";
  ctx.fillRect(242, 6, 51, 14);
  drawPixelText(ctx, "LOAD", 268, 7, "#9eb3c2", "center");
  drawPixelText(ctx, status.weightLabel, 268, 13, status.bandanaOn ? "#7cf083" : "#ffd23f", "center");
}

function drawZoroBubble(ctx: CanvasRenderingContext2D, sim: ZoroSimState, status: ZoroStatus) {
  if (sim.slashTimer > 0.45) return;

  const text = zoroSpeechText(status);
  const lines = wrapPixelText(text, 152);
  const lineW = lines.reduce((m, l) => Math.max(m, measurePixelText(l)), 0);
  const bw = Math.max(64, lineW + 14);
  const bh = lines.length * 7 + 7;

  const anchorX = ZORO_CENTER_X;
  const bx = Math.max(6, Math.min(ZORO_W - bw - 6, Math.round(anchorX - bw / 2)));
  const by = status.tier === "complete" ? 46 : 31;

  const accent = status.tier === "overdue" ? "#d9483b" : status.tier === "overdrive" ? "#7cf083" : "#2f8f47";

  ctx.fillStyle = "#14101c";
  ctx.fillRect(bx + 1, by, bw - 2, bh);
  ctx.fillRect(bx, by + 1, bw, bh - 2);
  ctx.fillStyle = "#f7f4eb";
  ctx.fillRect(bx + 2, by + 1, bw - 4, bh - 2);
  ctx.fillRect(bx + 1, by + 2, bw - 2, bh - 4);
  ctx.fillStyle = accent;
  ctx.fillRect(bx + 2, by + 2, 2, bh - 4);
  ctx.fillStyle = "#d9d2c5";
  ctx.fillRect(bx + 4, by + bh - 2, bw - 6, 1);

  const tailX = Math.max(bx + 12, Math.min(bx + bw - 12, anchorX));
  ctx.fillStyle = "#14101c";
  ctx.fillRect(tailX - 2, by + bh, 5, 2);
  ctx.fillRect(tailX - 1, by + bh + 2, 3, 2);
  ctx.fillRect(tailX, by + bh + 4, 2, 1);
  ctx.fillStyle = "#f7f4eb";
  ctx.fillRect(tailX - 1, by + bh - 1, 3, 2);
  ctx.fillRect(tailX, by + bh + 1, 2, 2);

  let ty = by + 4;
  for (const line of lines) {
    drawPixelText(ctx, line, bx + 7, ty, "#141923", "left");
    ty += 7;
  }
}

function drawCompleteBanner(ctx: CanvasRenderingContext2D, sim: ZoroSimState, status: ZoroStatus) {
  if (sim.flashAlpha > 0.08) {
    ctx.fillStyle = `rgba(235, 255, 238, ${Math.min(0.65, sim.flashAlpha * 0.65).toFixed(2)})`;
    ctx.fillRect(0, 27, ZORO_W, ZORO_H - 27);
  }
  if (status.tier !== "complete" || sim.slashTimer > 0.65) return;

  const label = "TRAINING COMPLETE!";
  const bw = measurePixelText(label) + 16;
  const bx = Math.round((ZORO_W - bw) / 2);
  const by = 30;
  ctx.fillStyle = "#14101c";
  ctx.fillRect(bx, by, bw, 13);
  ctx.fillStyle = "#7cf083";
  ctx.fillRect(bx + 1, by + 1, bw - 2, 11);
  ctx.fillStyle = "#14261f";
  ctx.fillRect(bx + 2, by + 2, bw - 4, 9);
  drawPixelText(ctx, label, ZORO_W / 2, by + 4, "#ffe866", "center", "#14101c");
}

/** Renders a full 300x200 Zoro's Workout frame onto `ctx`. */
export function renderZoroWorkoutFrame(
  ctx: CanvasRenderingContext2D,
  sim: ZoroSimState,
  status: ZoroStatus,
  options?: { reducedMotion?: boolean },
): void {
  const reducedMotion = !!options?.reducedMotion;
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  if (!reducedMotion && sim.shakeMag > 0.25) {
    const sx = Math.round(Math.sin(sim.elapsed * 65) * sim.shakeMag);
    const sy = Math.round(Math.cos(sim.elapsed * 78) * sim.shakeMag * 0.7);
    ctx.translate(sx, sy);
  }

  ctx.fillStyle = "#121a21";
  ctx.fillRect(-10, -10, ZORO_W + 20, ZORO_H + 20);

  drawSkyAndOcean(ctx, sim, status, reducedMotion);
  drawShipDeckAndProps(ctx, sim, status, reducedMotion);

  // Grounded elliptical contact shadow directly flush beneath Zoro's boots/hands
  const shadowRx = status.tier === "sleeping" || status.tier === "warmup" ? 27 : 20;
  ctx.save();
  ctx.globalAlpha = 0.52;
  drawPixelEllipse(ctx, ZORO_CENTER_X, ZORO_GROUND_Y, shadowRx, 3, "#140d07");
  ctx.restore();

  // Stepped pixel Haki / victory aura behind Zoro
  drawHakiAura(ctx, sim, status, reducedMotion);

  // Heroic 64x64 Zoro drawn at crisp integer scale=2!
  drawZoroSprite(ctx, ZORO_SPRITES[sim.pose], ZORO_CENTER_X, ZORO_GROUND_Y, { scale: 2 });

  // Massive iron barbells overlaid cleanly around his hands
  drawBarbellOverlay(ctx, sim, status, reducedMotion);

  drawZoroVfx(ctx, sim, status, reducedMotion);
  ctx.restore();

  drawZoroHud(ctx, sim, status, reducedMotion);
  drawCompleteBanner(ctx, sim, status);
  drawZoroBubble(ctx, sim, status);
}

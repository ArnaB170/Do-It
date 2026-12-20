/**
 * Pure 300x200 Canvas 2D pixel-art renderer for the "Lo-Fi Cat Desk" theme:
 * Cozy twilight room with wooden window overlooking city bokeh & rain,
 * 8 persistent trickling glass condensation droplets, ~20% amber interior window reflection,
 * wall shelf with spinning Lo-Fi Cassette Boombox & 4-bar pixel EQ, corkboard sticky notes,
 * brass architect lamp with 2x2 dithered golden light cone & drifting dust motes,
 * melting beeswax candle (timeUsed), 5-stage blooming pothos plant, steaming mug,
 * growing page stack, Study Partner, "Mochi" the orange tabby cat, and top Cassette Tape HUD.
 */
import {
  EQ_PALETTES,
  LOFI_DESK_Y,
  LOFI_H,
  LOFI_W,
  getMochiPosition,
  type LofiSimState,
  type LofiStatus,
} from "./lofi-desk-logic";
import {
  HUD_CAT_ICON,
  ICON_BUTTERFLY_0,
  ICON_BUTTERFLY_1,
  ICON_HEART,
  ICON_MUSIC_NOTE,
  ICON_STAR,
  MOCHI_SPRITES,
  PARTNER_SPRITES,
  drawLofiSprite,
  drawPixelIcon,
  type LofiSprite,
} from "./lofi-desk-sprites";
import { drawPixelText, measurePixelText } from "./pixel-battle-sprites";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function drawPixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  const rr = r * r;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(Math.max(0, rr - dy * dy)));
    ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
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
    ctx.fillRect(Math.round(x0 + (dx * i) / steps), Math.round(y0 + (dy * i) / steps), thickness, thickness);
  }
}

function drawDitheredLampCone(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean) {
  if (!status.lampOn) return;
  const warmMult = status.stage === "late-vigil" ? 0.72 : 1.0;
  const flicker = reducedMotion ? 1.0 : 0.96 + 0.04 * Math.sin(sim.elapsed * 5.2);
  const topX = 238;
  const topY = 92;
  const botY = 152;
  ctx.save();
  for (let y = topY; y < botY; y += 2) {
    const frac = (y - topY) / (botY - topY);
    const halfW = Math.round(14 + frac * 108);
    const cx = Math.round(topX - frac * 34);
    const alphaOuter = (0.09 + 0.07 * (1 - frac)) * warmMult * flicker;
    const alphaInner = (0.14 + 0.1 * (1 - frac)) * warmMult * flicker;
    for (let x = cx - halfW; x <= cx + halfW; x += 2) {
      const dist = Math.abs(x - cx) / Math.max(1, halfW);
      const checker = (((x >> 1) + (y >> 1)) & 1) === 0;
      if (dist < 0.48) {
        ctx.fillStyle = checker ? `rgba(255,223,158,${alphaInner.toFixed(3)})` : `rgba(244,184,96,${(alphaInner * 0.65).toFixed(3)})`;
        ctx.fillRect(x, y, 2, 2);
      } else if (dist < 0.82) {
        if (checker) {
          ctx.fillStyle = `rgba(244,184,96,${alphaOuter.toFixed(3)})`;
          ctx.fillRect(x, y, 2, 2);
        }
      } else if (((x >> 1) & 1) === 0 && ((y >> 1) & 1) === 0) {
        ctx.fillStyle = `rgba(244,184,96,${(alphaOuter * 0.5).toFixed(3)})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.restore();
}

function drawWindow(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean) {
  const t = reducedMotion ? 0 : sim.elapsed;
  const wx = 12;
  const wy = 32;
  const ww = 136;
  const wh = 94;

  // Outer walnut window frame shadow & molding
  ctx.fillStyle = "#19131a";
  ctx.fillRect(wx - 4, wy - 3, ww + 8, wh + 10);
  ctx.fillStyle = "#3d2822";
  ctx.fillRect(wx - 3, wy - 2, ww + 6, wh + 4);
  ctx.fillStyle = "#54372d";
  ctx.fillRect(wx - 2, wy - 1, ww + 4, 2);

  // Sky bands inside window
  const skyBands =
    status.stage === "golden-sunrise"
      ? ["#6d5a7b", "#9b6b76", "#d88a6d", "#f4b860", "#ffdf9e"]
      : status.stage === "starry-predawn"
        ? ["#080d1e", "#101833", "#1a2547", "#2e2d4f", "#5b4156"]
        : status.stage === "clearing-moon"
          ? ["#090e20", "#121a35", "#1b2646", "#233252", "#2b3d5c"]
          : status.stage === "late-vigil"
            ? ["#070914", "#0d1124", "#151a34", "#1c2240", "#22294a"]
            : ["#0b1021", "#11182e", "#18213d", "#202a4a", "#263354"];

  const bandH = Math.ceil(wh / skyBands.length);
  for (let i = 0; i < skyBands.length; i++) {
    ctx.fillStyle = skyBands[i];
    const by = wy + i * bandH;
    ctx.fillRect(wx, by, ww, Math.min(bandH, wy + wh - by));
  }

  // Stars & crescent moon
  if (status.stage === "clearing-moon" || status.stage === "starry-predawn") {
    const stars = [
      [24, 42], [38, 52], [54, 40], [72, 48], [88, 39], [104, 46],
      [122, 41], [136, 54], [30, 62], [62, 60], [96, 58], [130, 66],
      [44, 44], [112, 56], [82, 42], [18, 50],
    ];
    for (let i = 0; i < stars.length; i++) {
      const [sx, sy] = stars[i];
      if (status.stage === "clearing-moon" && i % 2 === 1) continue;
      const blink = reducedMotion ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(t * 2.1 + i * 1.3));
      ctx.fillStyle = blink > 0.72 ? "#f6ead7" : "#9bb8ff";
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, 1);
      if (status.stage === "starry-predawn" && i % 5 === 0 && blink > 0.85) {
        drawPixelIcon(ctx, ICON_STAR, sx - 2, sy - 2, "#ffdf9e");
      }
    }

    // Crisp crescent moon
    drawPixelCircle(ctx, 118, 48, 8, "#f6ead7");
    drawPixelCircle(ctx, 121, 46, 7, skyBands[0]);
  }

  // Periodic shooting star in starry-predawn
  if (status.stage === "starry-predawn" && sim.shootingStarTimer > 0) {
    const p = 1 - sim.shootingStarTimer / 0.85;
    const sx = Math.round(sim.shootingStarX + p * 68);
    const sy = Math.round(sim.shootingStarY + p * 26);
    drawPixelLine(ctx, sx - 16, sy - 6, sx, sy, "#9bb8ff", 1);
    drawPixelLine(ctx, sx - 8, sy - 3, sx, sy, "#ffdf9e", 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Sunrise sun arc peeking above distant skyline
  if (status.stage === "golden-sunrise") {
    drawPixelCircle(ctx, 84, 108, 22, "rgba(255,223,158,0.22)");
    drawPixelCircle(ctx, 84, 108, 15, "#f4b860");
    drawPixelCircle(ctx, 84, 108, 11, "#ffdf9e");
  }

  // Soft distant clouds
  if (status.stage !== "starry-predawn") {
    const drift = reducedMotion ? 0 : Math.round((t * 3) % 16);
    ctx.fillStyle = status.stage === "golden-sunrise" ? "rgba(255,204,173,0.45)" : "rgba(42,52,88,0.65)";
    ctx.fillRect(wx + 8 + (drift >> 1), wy + 12, 30, 5);
    ctx.fillRect(wx + 14 + (drift >> 1), wy + 9, 18, 4);
    ctx.fillRect(wx + 76 - (drift >> 2), wy + 16, 36, 5);
    ctx.fillRect(wx + 84 - (drift >> 2), wy + 13, 20, 4);
  }

  // Distant city skyline silhouettes & glowing warm bokeh windows
  const buildings = [
    { x: 12, w: 16, h: 30 },
    { x: 26, w: 18, h: 42 },
    { x: 42, w: 14, h: 24 },
    { x: 54, w: 20, h: 38 },
    { x: 72, w: 16, h: 28 },
    { x: 86, w: 18, h: 46 },
    { x: 102, w: 16, h: 34 },
    { x: 116, w: 20, h: 40 },
    { x: 134, w: 14, h: 26 },
  ];
  const silhouette =
    status.stage === "golden-sunrise" ? "#4e415e" : status.stage === "starry-predawn" ? "#11162c" : "#0e1326";
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const by = wy + wh - b.h;
    ctx.fillStyle = silhouette;
    ctx.fillRect(b.x, by, b.w, b.h);
    // Roof highlight
    ctx.fillStyle = status.stage === "golden-sunrise" ? "#9b6b76" : "#252f54";
    ctx.fillRect(b.x, by, b.w, 1);
    // Warm bokeh windows
    for (let ry = by + 4; ry < wy + wh - 5; ry += 6) {
      for (let rx = b.x + 3; rx < b.x + b.w - 4; rx += 5) {
        const hash = (rx * 13 + ry * 7 + i * 23) & 7;
        if (hash < 3) {
          ctx.fillStyle =
            status.stage === "golden-sunrise"
              ? "rgba(255,223,158,0.4)"
              : hash === 0
                ? "#f4b860"
                : hash === 1
                  ? "#e8834a"
                  : "#9bb8ff";
          ctx.fillRect(rx, ry, 2, 2);
        }
      }
    }
  }

  // Diagonal rain streaks in rainy stages
  if (status.stage !== "starry-predawn" && status.stage !== "golden-sunrise") {
    const count = status.stage === "clearing-moon" ? 12 : status.stage === "late-vigil" ? 16 : sim.rain.length;
    ctx.fillStyle = status.stage === "clearing-moon" ? "rgba(155,184,255,0.28)" : "rgba(155,184,255,0.46)";
    for (let i = 0; i < count; i++) {
      const r = sim.rain[i];
      const rx = Math.round(r.x);
      const ry = Math.round(r.y);
      if (rx >= wx && rx < wx + ww && ry >= wy && ry < wy + wh) {
        for (let k = 0; k < r.len; k++) {
          const px = rx - Math.floor(k * 0.35);
          const py = ry + k;
          if (px >= wx && px < wx + ww && py >= wy && py < wy + wh) {
            ctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }
  }

  // 8 persistent trickling glass condensation droplets
  if (status.stage !== "golden-sunrise") {
    for (let i = 0; i < sim.condensation.length; i++) {
      const c = sim.condensation[i];
      const wobble = reducedMotion ? 0 : Math.round(Math.sin(t * 2 + c.wiggle) * 0.8);
      const dx = clamp(Math.round(c.x) + wobble, wx + 2, wx + ww - 3);
      const dy = clamp(Math.round(c.y), wy + 2, wy + wh - 4);
      ctx.fillStyle = "rgba(155,184,255,0.28)";
      ctx.fillRect(dx, Math.max(wy + 1, dy - c.len - 2), 1, c.len + 2);
      ctx.fillStyle = "rgba(214,228,255,0.72)";
      ctx.fillRect(dx, dy, 2, 2);
      ctx.fillStyle = "#f6ead7";
      ctx.fillRect(dx, dy, 1, 1);
    }
  }

  // ~20%-opacity warm amber interior reflection silhouette of lamp shade & partner on the right windowpane
  if (status.lampOn && status.stage !== "golden-sunrise") {
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#f4b860";
    // Reflected study partner head & shoulders silhouette
    ctx.fillRect(102, 74, 16, 16);
    ctx.fillRect(96, 90, 28, 32);
    // Reflected lamp shade & glow
    ctx.fillRect(126, 62, 16, 8);
    ctx.fillStyle = "#ffdf9e";
    ctx.fillRect(128, 70, 12, 14);
    ctx.restore();
  }

  // Butterfly drifting near the sunny windowsill at 100%
  if (status.stage === "golden-sunrise") {
    const bx = Math.round(48 + Math.sin(sim.butterflyPhase) * 20);
    const by = Math.round(84 + Math.sin(sim.butterflyPhase * 2) * 7);
    const wing = Math.floor(t * 8) % 2 === 0 ? ICON_BUTTERFLY_0 : ICON_BUTTERFLY_1;
    drawPixelIcon(ctx, wing, bx, by, "#ffdf9e", "#6e4736", 1);
  }

  // Wooden window muntin crossbars
  ctx.fillStyle = "#3d2822";
  ctx.fillRect(wx + 66, wy, 4, wh);
  ctx.fillRect(wx, wy + 46, ww, 4);
  ctx.fillStyle = "#54372d";
  ctx.fillRect(wx + 67, wy, 1, wh);
  ctx.fillRect(wx, wy + 47, ww, 1);

  // Subtle diagonal glass gleam lines (true translucent tint)
  drawPixelLine(ctx, wx + 8, wy + 18, wx + 22, wy + 4, "rgba(246,234,215,0.12)", 1);
  drawPixelLine(ctx, wx + 80, wy + 24, wx + 98, wy + 6, "rgba(246,234,215,0.12)", 1);

  // Deep walnut windowsill
  ctx.fillStyle = "#5c3b2f";
  ctx.fillRect(wx - 6, wy + wh, ww + 12, 6);
  ctx.fillStyle = "#8a5c44";
  ctx.fillRect(wx - 6, wy + wh, ww + 12, 1);
  ctx.fillStyle = "#2b1b17";
  ctx.fillRect(wx - 4, wy + wh + 6, ww + 8, 2);
}

function drawWallAndDecor(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean) {
  const t = reducedMotion ? 0 : sim.elapsed;
  const wallBg = status.stage === "golden-sunrise" ? "#2e2433" : status.lampOn ? "#1b1a2e" : "#121528";
  ctx.fillStyle = wallBg;
  ctx.fillRect(-12, -12, LOFI_W + 24, LOFI_DESK_Y + 14);

  // Subtle vertical cozy wainscoting stripes on lower wall
  ctx.fillStyle = status.stage === "golden-sunrise" ? "#3b2c3b" : status.lampOn ? "#221f36" : "#171a30";
  for (let x = -4; x < LOFI_W + 12; x += 12) {
    ctx.fillRect(x, 118, 2, 30);
  }
  ctx.fillStyle = "#261c26";
  ctx.fillRect(-12, 118, LOFI_W + 24, 2);

  // Warm wall glow behind lamp during active lamp-on stages
  if (status.lampOn) {
    drawPixelCircle(ctx, 240, 96, 46, "rgba(244,184,96,0.08)");
    drawPixelCircle(ctx, 240, 96, 28, "rgba(255,223,158,0.08)");
  }

  // Wall shelf (top right)
  ctx.fillStyle = "#241614";
  ctx.fillRect(164, 57, 124, 3);
  ctx.fillStyle = "#6e4736";
  ctx.fillRect(162, 52, 126, 5);
  ctx.fillStyle = "#8a5c44";
  ctx.fillRect(162, 52, 126, 1);
  // Shelf brackets
  ctx.fillStyle = "#2e1f1b";
  ctx.fillRect(174, 57, 3, 6);
  ctx.fillRect(272, 57, 3, 6);

  // Stacked cozy books on left side of shelf
  const books = [
    { x: 168, y: 36, w: 6, h: 16, c: "#8f4a4a", hi: "#c7746d" },
    { x: 175, y: 39, w: 6, h: 13, c: "#3e5c76", hi: "#6a91b3" },
    { x: 182, y: 34, w: 5, h: 18, c: "#4f7a58", hi: "#82b38c" },
    { x: 188, y: 41, w: 7, h: 11, c: "#a87643", hi: "#f4b860" },
  ];
  for (const b of books) {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 1);
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.hi;
    ctx.fillRect(b.x, b.y + 2, b.w, 2);
  }

  // Mini trailing shelf vine on right end
  ctx.fillStyle = "#3f6e4b";
  ctx.fillRect(272, 43, 10, 9);
  ctx.fillStyle = "#6e4736";
  ctx.fillRect(273, 45, 8, 7);
  ctx.fillStyle = "#4f9d69";
  ctx.fillRect(270, 41, 4, 4);
  ctx.fillRect(276, 39, 5, 5);
  ctx.fillRect(281, 43, 3, 8);
  ctx.fillStyle = "#8fd18b";
  ctx.fillRect(277, 40, 2, 2);
  ctx.fillRect(282, 46, 2, 2);

  // Lo-Fi Cassette Boombox on shelf (interactive tap target)
  const bx = 208;
  const by = 33;
  const bw = 56;
  const bh = 19;
  const boomActive = status.stage !== "rain-off";
  const eqPal = EQ_PALETTES[sim.eqPaletteIndex % EQ_PALETTES.length];
  ctx.fillStyle = "#140e18";
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 1);
  ctx.fillStyle = "#322638";
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = "#54405c";
  ctx.fillRect(bx, by, bw, 2);
  // Speaker grilles
  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 3, by + 4, 12, 12);
  ctx.fillRect(bx + bw - 15, by + 4, 12, 12);
  ctx.fillStyle = "#403147";
  for (let gy = 5; gy <= 14; gy += 3) {
    ctx.fillRect(bx + 5, by + gy, 8, 1);
    ctx.fillRect(bx + bw - 13, by + gy, 8, 1);
  }
  // Cassette deck window in middle
  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 17, by + 4, 22, 8);
  ctx.fillStyle = boomActive ? eqPal[0] : "#5e5466";
  ctx.fillRect(bx + 18, by + 5, 20, 6);
  // Twin spinning mini reels
  const reelPhase = boomActive && !reducedMotion ? Math.floor(t * 10) % 2 : 0;
  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 21, by + 6, 4, 4);
  ctx.fillRect(bx + 31, by + 6, 4, 4);
  ctx.fillStyle = "#f6ead7";
  if (reelPhase === 0) {
    ctx.fillRect(bx + 22, by + 6, 2, 1);
    ctx.fillRect(bx + 32, by + 9, 2, 1);
  } else {
    ctx.fillRect(bx + 21, by + 7, 1, 2);
    ctx.fillRect(bx + 34, by + 7, 1, 2);
  }
  // Live 4-bar pixel EQ below cassette
  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 17, by + 13, 22, 4);
  for (let i = 0; i < 4; i++) {
    const barH = !boomActive
      ? 1
      : reducedMotion
        ? (i % 2 === 0 ? 3 : 2)
        : 1 + Math.floor((Math.sin(t * (7 + i * 1.9) + i * 1.3) * 0.5 + 0.5) * 3.4);
    ctx.fillStyle = eqPal[i % eqPal.length];
    ctx.fillRect(bx + 19 + i * 5, by + 17 - barH, 3, barH);
  }

  // Mini corkboard (fills with up to 6 pastel sticky notes, safely left of the lamp shade)
  const cx = 158;
  const cy = 68;
  const cw = 64;
  const ch = 38;
  ctx.fillStyle = "#140e18";
  ctx.fillRect(cx - 1, cy - 1, cw + 2, ch + 2);
  ctx.fillStyle = "#593b2e";
  ctx.fillRect(cx, cy, cw, ch);
  ctx.fillStyle = "#8a5c44";
  ctx.fillRect(cx + 2, cy + 2, cw - 4, ch - 4);
  // Corkboard speckles
  ctx.fillStyle = "#704935";
  for (let sy = cy + 4; sy < cy + ch - 4; sy += 5) {
    for (let sx = cx + 5 + (sy % 2) * 3; sx < cx + cw - 5; sx += 9) {
      ctx.fillRect(sx, sy, 2, 1);
    }
  }
  const noteColors = ["#ffdf9e", "#f7c797", "#9bb8ff", "#8fd18b", "#ff9e7d", "#f6ead7"];
  const notePositions = [
    [cx + 5, cy + 5],
    [cx + 24, cy + 6],
    [cx + 43, cy + 5],
    [cx + 7, cy + 20],
    [cx + 26, cy + 21],
    [cx + 44, cy + 20],
  ];
  for (let i = 0; i < Math.min(6, status.stickyNotes); i++) {
    const [nx, ny] = notePositions[i];
    ctx.fillStyle = "rgba(20,14,24,0.35)";
    ctx.fillRect(nx + 1, ny + 1, 13, 12);
    ctx.fillStyle = noteColors[i % noteColors.length];
    ctx.fillRect(nx, ny, 13, 12);
    ctx.fillStyle = "#e8834a";
    ctx.fillRect(nx + 5, ny + 1, 2, 2); // pushpin
    ctx.fillStyle = "#5e4a44";
    ctx.fillRect(nx + 2, ny + 5, 8, 1);
    ctx.fillRect(nx + 2, ny + 8, 6, 1);
    if (i % 2 === 0) ctx.fillRect(nx + 2, ny + 10, 4, 1);
  }

  // Brass architect desk lamp
  drawPixelLine(ctx, 276, 148, 284, 114, "#140e18", 4);
  drawPixelLine(ctx, 276, 148, 284, 114, "#a87643", 2);
  drawPixelLine(ctx, 284, 114, 252, 82, "#140e18", 4);
  drawPixelLine(ctx, 284, 114, 252, 82, "#f4b860", 2);
  // Lamp base
  ctx.fillStyle = "#140e18";
  ctx.fillRect(265, 145, 22, 6);
  ctx.fillStyle = "#8a5c44";
  ctx.fillRect(266, 146, 20, 4);
  ctx.fillStyle = "#f4b860";
  ctx.fillRect(268, 146, 16, 1);
  // Lamp shade tilted toward desk center (clear of corkboard)
  ctx.fillStyle = "#140e18";
  ctx.fillRect(228, 80, 26, 13);
  ctx.fillStyle = "#3e5c76";
  ctx.fillRect(230, 82, 22, 9);
  ctx.fillStyle = "#5e82a3";
  ctx.fillRect(232, 82, 18, 2);
  // Bulb inside shade
  ctx.fillStyle = status.lampOn ? "#ffdf9e" : "#5e5466";
  ctx.fillRect(232, 91, 18, 3);
  if (status.lampOn) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(237, 91, 8, 2);
  }
}

function drawDeskAndProps(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean, loopPhase?: number) {
  const t = reducedMotion ? 0 : sim.elapsed;

  // Main walnut desk top (overscanned)
  ctx.fillStyle = "#2b1b17";
  ctx.fillRect(-12, LOFI_DESK_Y - 1, LOFI_W + 24, 58);
  ctx.fillStyle = "#5c3b2f";
  ctx.fillRect(-12, LOFI_DESK_Y, LOFI_W + 24, 12);
  ctx.fillStyle = "#8a5c44";
  ctx.fillRect(-12, LOFI_DESK_Y, LOFI_W + 24, 2);
  // Subtle wood grain planks
  ctx.fillStyle = "#4a2e25";
  ctx.fillRect(10, LOFI_DESK_Y + 5, 48, 1);
  ctx.fillRect(88, LOFI_DESK_Y + 8, 62, 1);
  ctx.fillRect(190, LOFI_DESK_Y + 4, 54, 1);
  ctx.fillRect(256, LOFI_DESK_Y + 8, 40, 1);
  // Desk front apron / bevel
  ctx.fillStyle = "#3d2822";
  ctx.fillRect(-12, LOFI_DESK_Y + 12, LOFI_W + 24, 6);
  ctx.fillStyle = "#1f1414";
  ctx.fillRect(-12, LOFI_DESK_Y + 18, LOFI_W + 24, 36);
  // Subtle desk drawers hint
  ctx.fillStyle = "#2b1b17";
  ctx.fillRect(14, LOFI_DESK_Y + 23, 86, 22);
  ctx.fillRect(204, LOFI_DESK_Y + 23, 84, 22);
  ctx.fillStyle = "#6e4736";
  ctx.fillRect(48, LOFI_DESK_Y + 32, 18, 3);
  ctx.fillRect(237, LOFI_DESK_Y + 32, 18, 3);

  // 1) Terracotta pothos plant (5 growth stages)
  const px = 32;
  const py = 152;
  const pop = sim.plantPopTimer > 0 && !reducedMotion ? -Math.round(Math.sin((sim.plantPopTimer / 0.8) * Math.PI) * 3) : 0;
  ctx.fillStyle = "#140e18";
  ctx.fillRect(px - 10, py - 14, 20, 14);
  ctx.fillRect(px - 11, py - 17, 22, 4);
  ctx.fillStyle = "#b85c3e";
  ctx.fillRect(px - 9, py - 13, 18, 12);
  ctx.fillStyle = "#d97a54";
  ctx.fillRect(px - 10, py - 16, 20, 3);
  ctx.fillStyle = "#3b2720";
  ctx.fillRect(px - 8, py - 16, 16, 2); // soil

  if (status.plantStage >= 1) {
    // Stage 1: two tiny green leaves
    ctx.fillStyle = "#4f9d69";
    ctx.fillRect(px - 1, py - 24 + pop, 2, 8);
    ctx.fillRect(px - 5, py - 26 + pop, 4, 3);
    ctx.fillRect(px + 1, py - 25 + pop, 4, 3);
    ctx.fillStyle = "#8fd18b";
    ctx.fillRect(px - 4, py - 26 + pop, 2, 1);
    ctx.fillRect(px + 2, py - 25 + pop, 2, 1);
  }
  if (status.plantStage >= 2) {
    // Stage 2: leafy stems
    ctx.fillStyle = "#4f9d69";
    ctx.fillRect(px - 6, py - 30 + pop, 2, 14);
    ctx.fillRect(px + 4, py - 29 + pop, 2, 13);
    ctx.fillRect(px - 11, py - 31 + pop, 6, 4);
    ctx.fillRect(px + 5, py - 31 + pop, 6, 4);
    ctx.fillStyle = "#8fd18b";
    ctx.fillRect(px - 10, py - 31 + pop, 3, 2);
    ctx.fillRect(px + 6, py - 31 + pop, 3, 2);
  }
  if (status.plantStage >= 3) {
    // Stage 3: trailing pothos vines over pot rim
    ctx.fillStyle = "#3b7d53";
    ctx.fillRect(px - 13, py - 16 + pop, 3, 12);
    ctx.fillRect(px - 16, py - 8 + pop, 4, 4);
    ctx.fillRect(px + 10, py - 16 + pop, 3, 10);
    ctx.fillRect(px + 12, py - 9 + pop, 4, 3);
    ctx.fillStyle = "#8fd18b";
    ctx.fillRect(px - 15, py - 7 + pop, 2, 2);
    ctx.fillRect(px + 13, py - 8 + pop, 2, 1);
  }
  if (status.plantStage >= 4) {
    // Stage 4: blooming golden sunrise flower!
    drawPixelCircle(ctx, px, py - 33 + pop, 4, "#f4b860");
    drawPixelCircle(ctx, px, py - 33 + pop, 2, "#ffdf9e");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px, py - 34 + pop, 1, 1);
  }

  // 2) Melting beeswax glass candle (spatial timeUsed cue)
  const kx = 58;
  const ky = 152;
  const jarH = 14;
  const waxH = Math.max(2, Math.round(10 * status.candleLevel));
  ctx.fillStyle = "rgba(155,184,255,0.22)";
  ctx.fillRect(kx - 5, ky - jarH, 10, jarH);
  ctx.fillStyle = "#140e18";
  ctx.fillRect(kx - 6, ky - 1, 12, 2);
  ctx.fillRect(kx - 6, ky - jarH, 1, jarH);
  ctx.fillRect(kx + 5, ky - jarH, 1, jarH);
  // Beeswax fill
  ctx.fillStyle = "#e8a84a";
  ctx.fillRect(kx - 4, ky - waxH - 1, 8, waxH);
  ctx.fillStyle = "#ffdf9e";
  ctx.fillRect(kx - 3, ky - waxH - 1, 6, 2);
  // Flame
  const flick = loopPhase !== undefined ? (Math.floor(loopPhase * 4) % 2) : (reducedMotion ? 0 : Math.floor(t * 7) % 2);
  const flameY = ky - waxH - 4;
  drawPixelCircle(ctx, kx, flameY, 7, "rgba(244,184,96,0.18)");
  ctx.fillStyle = "#e8834a";
  ctx.fillRect(kx - 1 + flick, flameY - 2, 2, 4);
  ctx.fillStyle = "#ffdf9e";
  ctx.fillRect(kx, flameY - 1, 1, 2);

  // 3) Crumpled paper balls when behindPace (warm, wordless cue)
  if (status.behindPace) {
    ctx.fillStyle = "#d9c5a9";
    ctx.fillRect(198, 151, 5, 4);
    ctx.fillRect(205, 152, 4, 3);
    ctx.fillStyle = "#f6ead7";
    ctx.fillRect(199, 151, 2, 2);
    ctx.fillRect(206, 152, 2, 1);
  }

  // 4) Study Partner (scale 2x -> 52x60px)
  let partnerSprite: LofiSprite;
  if (status.stage === "rain-off") {
    const f = loopPhase !== undefined ? Math.floor(loopPhase * 2) % 2 : Math.floor(t * 1.1) % 2;
    partnerSprite = f === 0 ? PARTNER_SPRITES.idleDark0 : PARTNER_SPRITES.idleDark1;
  } else if (status.stage === "golden-sunrise") {
    const f = loopPhase !== undefined ? Math.floor(loopPhase * 2) % 2 : Math.floor(t * 0.45) % 2;
    partnerSprite = f === 0 ? PARTNER_SPRITES.stretchVictory : PARTNER_SPRITES.morningTea;
  } else if (sim.sipTeaTimer > 0 || sim.wakeTimer > 0) {
    partnerSprite = PARTNER_SPRITES.sipTea;
  } else if (sim.pageTurnTimer > 0) {
    partnerSprite = PARTNER_SPRITES.pageTurn;
  } else if (status.stage === "late-vigil") {
    partnerSprite = PARTNER_SPRITES.lateVigil;
  } else {
    const f = loopPhase !== undefined ? Math.floor(loopPhase * 4) % 2 : Math.floor(t * 2.8) % 2;
    partnerSprite = f === 0 ? PARTNER_SPRITES.write0 : PARTNER_SPRITES.write1;
  }
  drawLofiSprite(ctx, partnerSprite, 108, 160, { scale: 2 });

  // Headphone stand (holds headphones at 100% golden sunrise)
  const hsx = 136;
  ctx.fillStyle = "#140e18";
  ctx.fillRect(hsx - 4, 151, 8, 2);
  ctx.fillRect(hsx - 1, 136, 2, 15);
  if (status.stage === "golden-sunrise") {
    ctx.fillStyle = "#47364f";
    ctx.fillRect(hsx - 5, 134, 10, 3);
    ctx.fillRect(hsx - 6, 137, 3, 6);
    ctx.fillRect(hsx + 3, 137, 3, 6);
    ctx.fillStyle = "#876c91";
    ctx.fillRect(hsx - 4, 134, 8, 1);
  }

  // 5) Notebook (closed at 0% & 100%, open while working)
  const nbx = 144;
  const nby = 149;
  if (status.stage === "rain-off" || status.stage === "golden-sunrise") {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(nbx, nby, 34, 9);
    ctx.fillStyle = "#5c3b2f";
    ctx.fillRect(nbx + 1, nby + 1, 32, 7);
    ctx.fillStyle = "#f6ead7";
    ctx.fillRect(nbx + 3, nby + 6, 29, 2);
    ctx.fillStyle = "#f4b860";
    ctx.fillRect(nbx + 25, nby + 1, 2, 7); // bookmark strap
  } else {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(nbx - 2, nby - 1, 40, 10);
    ctx.fillStyle = "#f6ead7";
    ctx.fillRect(nbx, nby, 17, 8);
    ctx.fillRect(nbx + 19, nby, 17, 8);
    ctx.fillStyle = "#d9c5a9";
    ctx.fillRect(nbx + 17, nby, 2, 8); // spine crease
    ctx.fillStyle = "#5e5466";
    ctx.fillRect(nbx + 2, nby + 2, 12, 1);
    ctx.fillRect(nbx + 2, nby + 4, 10, 1);
    ctx.fillRect(nbx + 21, nby + 2, 11, 1);
    ctx.fillRect(nbx + 21, nby + 4, 8, 1);
  }

  // 6) Growing stack of finished pages with colored tabs
  if (status.stackedPages > 0) {
    const sx = 184;
    const tabColors = ["#f4b860", "#ff9e7d", "#8fd18b", "#9bb8ff"];
    for (let i = 0; i < status.stackedPages; i++) {
      const pyRow = 154 - i * 2;
      ctx.fillStyle = "#140e18";
      ctx.fillRect(sx - 1, pyRow, 22, 3);
      ctx.fillStyle = i % 2 === 0 ? "#f6ead7" : "#e5d5bc";
      ctx.fillRect(sx, pyRow, 20, 2);
      if (i % 2 === 0) {
        ctx.fillStyle = tabColors[i % tabColors.length];
        ctx.fillRect(sx + 20, pyRow, 2, 2);
      }
    }
  }

  // 7) Steaming ceramic tea mug
  const mx = 212;
  const my = 153;
  ctx.fillStyle = "#140e18";
  ctx.fillRect(mx - 5, my - 11, 10, 11);
  ctx.fillRect(mx + 5, my - 9, 3, 6);
  ctx.fillStyle = "#f6ead7";
  ctx.fillRect(mx - 4, my - 10, 8, 9);
  ctx.fillStyle = "#4f9d69";
  ctx.fillRect(mx - 4, my - 6, 8, 2);
  ctx.fillStyle = "#8f5b3c";
  ctx.fillRect(mx - 3, my - 10, 6, 1); // tea surface
  // Curling pixel steam wisps
  for (let i = 0; i < sim.steam.length; i++) {
    const s = sim.steam[i];
    const a = 1 - s.age / s.maxAge;
    if (a <= 0.12) continue;
    ctx.fillStyle = `rgba(246,234,215,${(a * 0.58).toFixed(3)})`;
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
  }

  // 8) "Mochi" the Orange Tabby Cat (scale 2x -> 36x30px)
  const pos = getMochiPosition(sim, status);
  let catSprite: LofiSprite;
  if (status.stage === "rain-off") {
    const f = loopPhase !== undefined ? Math.floor(loopPhase * 2) % 2 : Math.floor(t * 1.1) % 2;
    catSprite = f === 0 ? MOCHI_SPRITES.sleepNotebook0 : MOCHI_SPRITES.sleepNotebook1;
  } else if (sim.petTimer > 0) {
    catSprite = MOCHI_SPRITES.happyPet;
  } else if (status.stage === "golden-sunrise") {
    catSprite = MOCHI_SPRITES.sillSunbathe;
  } else if (sim.catAction === "wakeStretch") {
    catSprite = MOCHI_SPRITES.wakeStretch;
  } else if (sim.catAction === "windowWatch") {
    catSprite = MOCHI_SPRITES.windowWatch;
  } else if (sim.catAction === "pawBoop") {
    catSprite = MOCHI_SPRITES.pawBoop;
  } else if (sim.catAction === "elbowNudge" || status.stage === "late-vigil") {
    catSprite = MOCHI_SPRITES.elbowNudge;
  } else {
    const f = loopPhase !== undefined ? Math.floor(loopPhase * 2) % 2 : Math.floor(t * 1.8) % 2;
    catSprite = f === 0 ? MOCHI_SPRITES.loaf0 : MOCHI_SPRITES.loaf1;
  }
  const perkY = sim.catEarPerkTimer > 0 && !reducedMotion && Math.floor(t * 12) % 2 === 0 ? -1 : 0;
  drawLofiSprite(ctx, catSprite, pos.x, pos.y + perkY, { scale: 2 });

  // Sleepy z · z · Z when napping on closed notebook
  if (status.stage === "rain-off") {
    const bob =
      loopPhase !== undefined
        ? Math.round(Math.sin(loopPhase * Math.PI * 2) * 2)
        : reducedMotion
          ? 0
          : Math.round(Math.sin(t * 2.1) * 2);
    drawPixelText(ctx, "z", pos.x + 12, pos.y - 26 + bob, "#9bb8ff", "left", "#140e18");
    drawPixelText(ctx, "Z", pos.x + 18, pos.y - 34 - bob, "#f6ead7", "left", "#140e18");
  }
}

function drawLightingAndFx(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean) {
  const t = reducedMotion ? 0 : sim.elapsed;

  // Slanting golden-peach sunrise sunbeams across room at 100%
  if (status.stage === "golden-sunrise") {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const startX = 28 + i * 32;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,223,158,0.13)" : "rgba(255,158,125,0.09)";
      for (let y = 34; y < 176; y += 2) {
        const shift = Math.round((y - 34) * 0.95);
        ctx.fillRect(startX + shift, y, 16, 2);
      }
    }
    ctx.restore();
  }

  // Drifting golden dust motes under lamp cone
  if (status.lampOn || status.stage === "golden-sunrise") {
    for (let i = 0; i < sim.dust.length; i++) {
      const m = sim.dust[i];
      const blink = reducedMotion ? 0.8 : 0.45 + 0.55 * Math.sin(t * 2.4 + m.phase);
      if (blink > 0.35) {
        ctx.fillStyle = status.stage === "golden-sunrise" ? "rgba(255,223,158,0.72)" : "rgba(244,184,96,0.68)";
        ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      }
    }
  }

  // Step 1 lamp-on click flash
  if (sim.lampFlashTimer > 0 && !reducedMotion) {
    const a = (sim.lampFlashTimer / 0.7) * 0.28;
    ctx.fillStyle = `rgba(255,223,158,${a.toFixed(3)})`;
    ctx.fillRect(0, 0, LOFI_W, LOFI_H);
  }

  // Active particles (music notes, hearts, pollen, sparks)
  for (let i = 0; i < sim.particles.length; i++) {
    const pt = sim.particles[i];
    const alpha = clamp(1 - pt.life / pt.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.kind === "note") {
      drawPixelIcon(ctx, ICON_MUSIC_NOTE, pt.x, pt.y, pt.color, "#140e18");
    } else if (pt.kind === "heart") {
      drawPixelIcon(ctx, ICON_HEART, pt.x, pt.y, pt.color, "#140e18");
    } else if (pt.kind === "pollen") {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
    }
    ctx.restore();
  }

  // Floating popups with tiny dark pill backdrop for crisp legibility
  for (let i = 0; i < sim.popups.length; i++) {
    const pop = sim.popups[i];
    const alpha = clamp((1 - pop.life / pop.maxLife) * 1.35, 0, 1);
    const px = clamp(Math.round(pop.x), 38, LOFI_W - 38);
    const py = clamp(Math.round(pop.y), 34, LOFI_H - 18);
    const tw = measurePixelText(pop.text);
    ctx.save();
    ctx.globalAlpha = alpha * 0.86;
    ctx.fillStyle = "#19131a";
    ctx.fillRect(px - Math.round(tw / 2) - 3, py - 2, tw + 6, 9);
    ctx.globalAlpha = alpha;
    drawPixelText(ctx, pop.text, px, py, pop.color, "center", "#140e18");
    ctx.restore();
  }
}

function drawCassetteHud(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, reducedMotion: boolean) {
  const t = reducedMotion ? 0 : sim.elapsed;
  const x = 6;
  const y = 2;
  const w = LOFI_W - 12;
  const h = 26;

  // Outer warm espresso cassette casing
  ctx.fillStyle = "#140e18";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = "#19131a";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#f4b860";
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);

  // Cream top label strip
  ctx.fillStyle = "#2b2029";
  ctx.fillRect(x + 2, y + 2, w - 4, 11);

  // Cat icon + cassette title
  drawLofiSprite(ctx, HUD_CAT_ICON, x + 10, y + 12, { scale: 1 });
  drawPixelText(ctx, "[LO-FI] STUDY", x + 19, y + 5, "#f6ead7", "left", "#140e18");

  // Spinning mini tape reels inside label bar
  const reelOn = status.stage !== "rain-off" && !reducedMotion;
  const spin = reelOn ? Math.floor(t * 8) % 2 : 0;
  for (const rx of [x + 124, x + 142]) {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(rx, y + 4, 7, 7);
    ctx.fillStyle = "#f4b860";
    ctx.fillRect(rx + 1, y + 5, 5, 5);
    ctx.fillStyle = "#19131a";
    ctx.fillRect(rx + 2, y + 6, 3, 3);
    ctx.fillStyle = "#f6ead7";
    if (spin === 0) {
      ctx.fillRect(rx + 3, y + 5, 1, 1);
      ctx.fillRect(rx + 3, y + 9, 1, 1);
    } else {
      ctx.fillRect(rx + 1, y + 7, 1, 1);
      ctx.fillRect(rx + 5, y + 7, 1, 1);
    }
  }

  // Right-side PAGES count & compact progress bar
  const countLabel = status.total > 0 ? `PAGES: ${status.doneCount}/${status.total}` : `${Math.round(status.progress * 100)}%`;
  const countW = measurePixelText(countLabel);
  drawPixelText(ctx, countLabel, x + w - 6, y + 5, "#ffdf9e", "right", "#140e18");

  const barW = 54;
  const barX = x + w - countW - barW - 14;
  if (barX > x + 152) {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(barX, y + 6, barW, 4);
    ctx.fillStyle = "#3d2822";
    ctx.fillRect(barX + 1, y + 7, barW - 2, 2);
    const fillW = Math.round((barW - 2) * clamp(sim.progressVis, 0, 1));
    ctx.fillStyle = status.stage === "golden-sunrise" ? "#8fd18b" : "#f4b860";
    ctx.fillRect(barX + 1, y + 7, fillW, 2);
  }

  // Bottom whisper row (warm, low-demand body-doubling copy)
  ctx.fillStyle = "#1e1620";
  ctx.fillRect(x + 2, y + 14, w - 4, 10);
  const whisperColor =
    status.stage === "golden-sunrise"
      ? "#ffdf9e"
      : status.behindPace || status.stage === "late-vigil"
        ? "#f7c797"
        : "#d9c5a9";
  drawPixelText(ctx, status.whisper, Math.round(LOFI_W / 2), y + 16, whisperColor, "center", "#140e18");
}

export function renderLofiDeskFrame(
  ctx: CanvasRenderingContext2D,
  sim: LofiSimState,
  status: LofiStatus,
  options?: { reducedMotion?: boolean },
): void {
  const reducedMotion = !!options?.reducedMotion;
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  ctx.fillStyle = "#0b1021";
  ctx.fillRect(-12, -12, LOFI_W + 24, LOFI_H + 24);

  drawWallAndDecor(ctx, sim, status, reducedMotion);
  drawWindow(ctx, sim, status, reducedMotion);
  drawDitheredLampCone(ctx, sim, status, reducedMotion);
  drawDeskAndProps(ctx, sim, status, reducedMotion);
  drawLightingAndFx(ctx, sim, status, reducedMotion);
  drawCassetteHud(ctx, sim, status, reducedMotion);

  ctx.restore();
}

/**
 * Deterministic 1.0s seamless loop renderer for remote lock-screen frame-loop export
 * (16 frames @ 16fps = zero rAF jitter, zero loop seam between frame 15 and frame 0).
 */
export function renderLofiSeamlessLoopFrame(
  ctx: CanvasRenderingContext2D,
  status: LofiStatus,
  phase01: number,
): void {
  const u = ((phase01 % 1) + 1) % 1;
  const tau = Math.PI * 2;
  const rainCycles = status.behindPace ? 2 : 1;

  const rain = Array.from({ length: 34 }, (_, i) => {
    const s1 = (i * 73 + 19) % 136;
    const s2 = (i * 41 + 11) % 94;
    const x = 12 + (((s1 - u * 34 * rainCycles) % 136) + 136) % 136;
    const y = 32 + ((s2 + u * 94 * rainCycles) % 94);
    return { x, y, speed: 0, len: 7 + (i % 5) };
  });

  const dropCols = [26, 44, 62, 74, 96, 114, 128, 139];
  const condensation = dropCols.map((baseX, i) => {
    const y0 = 38 + ((i * 19) % 72);
    const dy = (u * 90 + y0 - 34) % 90;
    return {
      x: baseX,
      y: 34 + dy,
      speed: 0,
      len: 3 + (i % 2) * 2,
      wiggle: i * 1.17,
    };
  });

  const dust = Array.from({ length: 16 }, (_, i) => {
    const bx = 122 + ((i * 29) % 128);
    const by = 96 + ((i * 17) % 50);
    const phase = (i * 1.37) % tau;
    return {
      x: bx + Math.cos(u * tau + phase) * 4,
      y: by + Math.sin(u * tau + phase) * 3,
      vx: 0,
      vy: 0,
      phase,
    };
  });

  const steam = Array.from({ length: 6 }, (_, i) => {
    const p = (u + i / 6) % 1;
    return {
      x: 213 + Math.sin(p * tau + i) * 2.5,
      y: 136 - p * 24,
      age: p * 2.2,
      maxAge: 2.2,
      drift: 0,
    };
  });

  const sim: LofiSimState = {
    elapsed: u,
    progressVis: status.progress,
    rain,
    condensation,
    dust,
    steam,
    particles: [],
    popups: [],
    nextCatActionIn: 15,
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
    shootingStarTimer: status.stage === "starry-predawn" && u < 0.85 ? 0.85 - u : 0,
    shootingStarX: 28,
    shootingStarY: 42,
    butterflyPhase: u * tau,
    rngState: 0x64a17e2d,
    nextSteamIn: 1,
    nextShootingStarIn: 5,
  };

  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.fillStyle = "#0b1021";
  ctx.fillRect(-12, -12, LOFI_W + 24, LOFI_H + 24);

  // Use exact periodic integers so frame 15 wraps seamlessly into frame 0
  drawWallAndDecorLoop(ctx, sim, status, u);
  drawWindowLoop(ctx, sim, status, u);
  drawDitheredLampCone(ctx, sim, status, false);
  drawDeskAndPropsLoop(ctx, sim, status, u);
  drawLightingAndFxLoop(ctx, sim, status, u);
  drawCassetteHudLoop(ctx, sim, status, u);

  ctx.restore();
}

function drawWallAndDecorLoop(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, u: number) {
  drawWallAndDecor(ctx, sim, status, true);
  // Overwrite live boombox spinning reels & 4-bar EQ with exact periodic motion
  const bx = 208;
  const by = 33;
  const boomActive = status.stage !== "rain-off";
  const eqPal = EQ_PALETTES[sim.eqPaletteIndex % EQ_PALETTES.length];
  if (!boomActive) return;

  const spin = Math.floor(u * 4) % 2;
  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 21, by + 6, 4, 4);
  ctx.fillRect(bx + 31, by + 6, 4, 4);
  ctx.fillStyle = "#f6ead7";
  if (spin === 0) {
    ctx.fillRect(bx + 22, by + 6, 2, 1);
    ctx.fillRect(bx + 32, by + 9, 2, 1);
  } else {
    ctx.fillRect(bx + 21, by + 7, 1, 2);
    ctx.fillRect(bx + 34, by + 7, 1, 2);
  }

  ctx.fillStyle = "#19131a";
  ctx.fillRect(bx + 17, by + 13, 22, 4);
  const tau = Math.PI * 2;
  for (let i = 0; i < 4; i++) {
    const barH = 1 + Math.floor((Math.sin(u * tau * (i % 2 === 0 ? 1 : 2) + i * 1.4) * 0.5 + 0.5) * 3.4);
    ctx.fillStyle = eqPal[i % eqPal.length];
    ctx.fillRect(bx + 19 + i * 5, by + 17 - barH, 3, barH);
  }
}

function drawWindowLoop(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, u: number) {
  drawWindow(ctx, sim, status, true);
  const tau = Math.PI * 2;
  // Subtle periodic twinkling stars in clearing-moon / starry-predawn
  if (status.stage === "clearing-moon" || status.stage === "starry-predawn") {
    const stars = [
      [24, 42], [38, 52], [54, 40], [72, 48], [88, 39], [104, 46],
      [122, 41], [136, 54], [30, 62], [62, 60], [96, 58], [130, 66],
      [44, 44], [112, 56], [82, 42], [18, 50],
    ];
    for (let i = 0; i < stars.length; i++) {
      if (status.stage === "clearing-moon" && i % 2 === 1) continue;
      const [sx, sy] = stars[i];
      const blink = 0.45 + 0.55 * Math.abs(Math.sin(u * tau + i * 0.9));
      ctx.fillStyle = blink > 0.7 ? "#f6ead7" : "#9bb8ff";
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, 1);
    }
  }
  // Gentle periodic butterfly hover at 100%
  if (status.stage === "golden-sunrise") {
    const bx = Math.round(48 + Math.sin(u * tau) * 16);
    const by = Math.round(84 + Math.sin(u * tau * 2) * 5);
    const wing = Math.floor(u * 8) % 2 === 0 ? ICON_BUTTERFLY_0 : ICON_BUTTERFLY_1;
    drawPixelIcon(ctx, wing, bx, by, "#ffdf9e", "#6e4736", 1);
  }
}

function drawDeskAndPropsLoop(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, u: number) {
  drawDeskAndProps(ctx, sim, status, true, u);
}

function drawLightingAndFxLoop(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, u: number) {
  const tau = Math.PI * 2;
  if (status.stage === "golden-sunrise") {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const startX = 28 + i * 32;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,223,158,0.13)" : "rgba(255,158,125,0.09)";
      for (let y = 34; y < 176; y += 2) {
        ctx.fillRect(startX + Math.round((y - 34) * 0.95), y, 16, 2);
      }
    }
    ctx.restore();
  }
  if (status.lampOn || status.stage === "golden-sunrise") {
    for (let i = 0; i < sim.dust.length; i++) {
      const m = sim.dust[i];
      const blink = 0.45 + 0.55 * Math.sin(u * tau + m.phase);
      if (blink > 0.35) {
        ctx.fillStyle = status.stage === "golden-sunrise" ? "rgba(255,223,158,0.72)" : "rgba(244,184,96,0.68)";
        ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      }
    }
  }
}

function drawCassetteHudLoop(ctx: CanvasRenderingContext2D, sim: LofiSimState, status: LofiStatus, u: number) {
  drawCassetteHud(ctx, sim, status, true);
  if (status.stage === "rain-off") return;
  const x = 6;
  const y = 2;
  const spin = Math.floor(u * 4) % 2;
  for (const rx of [x + 124, x + 142]) {
    ctx.fillStyle = "#140e18";
    ctx.fillRect(rx, y + 4, 7, 7);
    ctx.fillStyle = "#f4b860";
    ctx.fillRect(rx + 1, y + 5, 5, 5);
    ctx.fillStyle = "#19131a";
    ctx.fillRect(rx + 2, y + 6, 3, 3);
    ctx.fillStyle = "#f6ead7";
    if (spin === 0) {
      ctx.fillRect(rx + 3, y + 5, 1, 1);
      ctx.fillRect(rx + 3, y + 9, 1, 1);
    } else {
      ctx.fillRect(rx + 1, y + 7, 1, 1);
      ctx.fillRect(rx + 5, y + 7, 1, 1);
    }
  }
}

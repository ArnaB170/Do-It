/**
 * Draws the wallpaper on a canvas: blurred scene backdrop, the scene itself (SVG rasterised + particle
 * canvas), and a dark panel with the title, countdown, progress and steps. All text is drawn with
 * canvas text calls (plain text by construction; an SVG-as-image could not use the page's web fonts).
 */
import {
  derive, formatTimeLeft, paceStatus, pickWallpaperSteps, timeLeft, wallpaperLayout,
  type Step, type WallpaperScene,
} from "@do-it/scene-core";

const C = {
  text: "#f1efe9",
  text2: "#b9b4aa",
  text3: "#8a867e",
  accent: "#d9b26f",
  accentInk: "#1a1408",
  good: "#8fbf8a",
  bad: "#e08a78",
  panel: "rgba(12, 13, 15, 0.80)",
  panelBorder: "rgba(255, 255, 255, 0.10)",
  track: "rgba(255, 255, 255, 0.12)",
};

export interface ComposeInput {
  scene: WallpaperScene;
  /** Rasterised scene SVG or pixel canvas at layout.scene size (or larger). */
  sceneImage: CanvasImageSource;
  /** The live particle canvas, drawn over the scene when present. */
  particles: HTMLCanvasElement | null;
  sceneAspect: number;
  background: string;
  fontFamily: string;
  now: Date;
  pixel?: boolean;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Trims text to fit maxWidth, adding an ellipsis. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  let lo = 0, hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(chars.slice(0, mid).join("").trimEnd() + "…").width <= maxWidth) lo = mid; else hi = mid - 1;
  }
  return chars.slice(0, lo).join("").trimEnd() + "…";
}

/** Word-wraps into at most maxLines lines; the last line is ellipsised if needed. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxWidth || !line) { line = test; continue; }
    lines.push(line);
    line = words[i];
    if (lines.length === maxLines - 1) { line = words.slice(i).join(" "); break; }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines).map((l) => fit(ctx, l, maxWidth));
}

function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, aspect: number, w: number, h: number) {
  let dw = w, dh = w / aspect;
  if (dh < h) { dh = h; dw = h * aspect; }
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export function composeSceneOnly(
  canvas: HTMLCanvasElement,
  input: { sceneImage: CanvasImageSource; particles: HTMLCanvasElement | null; background: string; width: number; height: number; pixel?: boolean },
): void {
  const { sceneImage, particles, background, width, height, pixel } = input;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = !pixel;
  ctx.drawImage(sceneImage, 0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  if (particles && particles.width > 0 && particles.height > 0) ctx.drawImage(particles, 0, 0, width, height);
}

export function composeWallpaper(canvas: HTMLCanvasElement, input: ComposeInput): void {
  const { scene, sceneImage, particles, sceneAspect, background, fontFamily, now, pixel } = input;
  const W = scene.width, H = scene.height;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  const L = wallpaperLayout(W, H, scene.safeTop, sceneAspect);
  const u = L.u;
  const font = (weight: number, size: number) => `${weight} ${Math.round(size)}px ${fontFamily}`;

  // 1. Backdrop: theme colour, the scene enlarged and blurred, then a darkening gradient.
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.filter = `blur(${Math.round(9 * u)}px) saturate(1.1)`;
  cover(ctx, sceneImage, sceneAspect, W, H);
  ctx.restore();
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(0,0,0,0.30)");
  shade.addColorStop(0.45, "rgba(0,0,0,0.25)");
  shade.addColorStop(1, "rgba(0,0,0,0.62)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // 2. The scene, sharp, with rounded corners.
  const s = L.scene;
  ctx.save();
  roundRect(ctx, s.x, s.y, s.w, s.h, 4.5 * u);
  ctx.clip();
  ctx.fillStyle = background;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.imageSmoothingEnabled = !pixel;
  ctx.drawImage(sceneImage, s.x, s.y, s.w, s.h);
  ctx.imageSmoothingEnabled = true;
  if (particles && particles.width > 0 && particles.height > 0) ctx.drawImage(particles, s.x, s.y, s.w, s.h);
  ctx.restore();
  ctx.save();
  roundRect(ctx, s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1, 4.5 * u);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = Math.max(1, 0.25 * u);
  ctx.stroke();
  ctx.restore();

  // 3. Panel.
  const p = L.panel;
  const pad = 5.5 * u;
  const steps: Step[] = scene.steps;
  const d = derive(steps, scene.deadline, now);
  const left = timeLeft(scene.deadline.end, now);
  const status = paceStatus(d);

  const titleSize = 6.4 * u, subSize = 3.6 * u, metaSize = 4.4 * u, rowH = 7.6 * u, labelSize = 4.2 * u, box = 4.4 * u;
  ctx.font = font(700, titleSize);
  const innerW = p.w - pad * 2;
  const titleLines = wrap(ctx, scene.title || "Untitled task", innerW, 2);

  const headerH = pad + titleLines.length * titleSize * 1.2 + subSize * 1.9 + metaSize * 1.6 + 1.6 * u + 4.5 * u;
  const rowsFit = Math.max(0, Math.floor((p.h - headerH - pad * 0.8) / rowH));
  const { shown, more } = pickWallpaperSteps(steps, rowsFit);
  const usedRows = shown.length + (more > 0 && rowsFit > 0 ? 1 : 0) + (steps.length === 0 ? 1 : 0);
  const panelH = Math.min(p.h, headerH + usedRows * rowH + pad * 0.9);
  const py = p.y + p.h - panelH; // panel hugs the bottom of its area

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 6 * u;
  ctx.shadowOffsetY = 1.5 * u;
  roundRect(ctx, p.x, py, p.w, panelH, 5.5 * u);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, p.x + 0.5, py + 0.5, p.w - 1, panelH - 1, 5.5 * u);
  ctx.strokeStyle = C.panelBorder;
  ctx.lineWidth = Math.max(1, 0.25 * u);
  ctx.stroke();

  const x0 = p.x + pad;
  let y = py + pad;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  // Title
  ctx.fillStyle = C.text;
  ctx.font = font(700, titleSize);
  for (const line of titleLines) { ctx.fillText(line, x0, y); y += titleSize * 1.2; }

  // Due date
  ctx.font = font(500, subSize);
  ctx.fillStyle = C.text2;
  const due = scene.deadline.end;
  const dueText = `Due ${due.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}, ${due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  ctx.fillText(fit(ctx, dueText, innerW), x0, y + 0.3 * u);
  y += subSize * 1.9;

  // Countdown · pace, and progress % on the right
  ctx.font = font(600, metaSize);
  const pct = `${Math.round(d.progress * 100)}%`;
  const pctW = ctx.measureText(pct).width;
  ctx.fillStyle = d.finale ? C.good : C.accent;
  ctx.textAlign = "right";
  ctx.fillText(pct, x0 + innerW, y);
  ctx.textAlign = "left";
  const countdown = d.finale ? "Complete" : left.overdue ? formatTimeLeft(left) : `${formatTimeLeft(left)} left`;
  ctx.fillStyle = left.overdue && !d.finale ? C.bad : C.text;
  ctx.fillText(fit(ctx, countdown, innerW - pctW - 3 * u), x0, y);
  const cw = Math.min(ctx.measureText(countdown).width, innerW - pctW - 3 * u);
  if (!d.finale && status.kind !== "overdue") {
    ctx.font = font(500, metaSize * 0.82);
    ctx.fillStyle = status.tone === "good" ? C.good : status.tone === "warn" ? C.accent : C.bad;
    const paceText = ` · ${status.label}`;
    if (cw + ctx.measureText(paceText).width < innerW - pctW - 3 * u) ctx.fillText(paceText, x0 + cw, y + metaSize * 0.12);
  }
  y += metaSize * 1.6;

  // Progress bar with a time marker
  const barH = 1.6 * u;
  roundRect(ctx, x0, y, innerW, barH, barH / 2);
  ctx.fillStyle = C.track;
  ctx.fill();
  if (d.progress > 0) {
    roundRect(ctx, x0, y, Math.max(barH, innerW * d.progress), barH, barH / 2);
    ctx.fillStyle = d.finale ? C.good : C.accent;
    ctx.fill();
  }
  if (!d.finale) {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(x0 + innerW * Math.min(1, d.timeUsed) - 0.2 * u, y - 0.8 * u, 0.4 * u, barH + 1.6 * u);
  }
  y += barH + 4.5 * u;

  // Steps
  ctx.font = font(400, labelSize);
  if (steps.length === 0) {
    ctx.fillStyle = C.text3;
    ctx.fillText("No steps yet", x0, y + (rowH - labelSize) / 2);
  }
  for (const step of shown) {
    const by = y + (rowH - box) / 2;
    roundRect(ctx, x0, by, box, box, 1.1 * u);
    if (step.done) {
      ctx.fillStyle = C.accent;
      ctx.fill();
      ctx.strokeStyle = C.accentInk;
      ctx.lineWidth = 0.7 * u;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x0 + box * 0.25, by + box * 0.52);
      ctx.lineTo(x0 + box * 0.43, by + box * 0.7);
      ctx.lineTo(x0 + box * 0.76, by + box * 0.32);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 0.4 * u;
      ctx.stroke();
    }
    const lx = x0 + box + 3 * u;
    const ly = y + (rowH - labelSize) / 2 - 0.2 * u;
    ctx.font = font(step.done ? 400 : 500, labelSize);
    ctx.fillStyle = step.done ? C.text3 : C.text;
    const label = fit(ctx, step.label, innerW - box - 3 * u);
    ctx.fillText(label, lx, ly);
    if (step.done) {
      const lw = ctx.measureText(label).width;
      ctx.fillRect(lx, ly + labelSize * 0.55, lw, Math.max(1, 0.22 * u));
    }
    y += rowH;
  }
  if (more > 0 && rowsFit > 0) {
    ctx.font = font(500, labelSize * 0.95);
    ctx.fillStyle = C.text2;
    ctx.fillText(`+${more} more`, x0 + box + 3 * u, y + (rowH - labelSize) / 2);
  }
}

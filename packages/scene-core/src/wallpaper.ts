/**
 * "Save as wallpaper": protocol and layout for the web /embed/wallpaper page. Pure, shared, unit-tested.
 *
 *   page → host: "ready"
 *   host → page: JSON scene message (same as /embed) plus { width, height, safeTop } in device pixels
 *   host → page: "export"
 *   page → host: JSON { type: "wallpaper", png: <base64>, width, height }  or  { type: "wallpaper-error", message }
 */
import type { Step } from "./derive";
import { parseJsonMessage, sceneFromJson, type SceneMessage, type SceneMessageInput } from "./embed";

export const WALLPAPER_EXPORT = "export";
export const WALLPAPER_EXPORT_SCENE = "export-scene";
export const WALLPAPER_EXPORT_SCENE_FRAMES = "export-scene-frames";
/** Maximum number of animated frames accepted for remote live-wallpaper loops. */
export const WALLPAPER_MAX_FRAMES = 16;
/** Longest side the page will draw; bigger requests are scaled down keeping the aspect ratio. */
export const WALLPAPER_MAX_SIDE = 4096;
export const WALLPAPER_MIN_SIDE = 320;
/** Steps listed on the wallpaper before "+N more". */
export const WALLPAPER_MAX_STEPS = 6;

export interface WallpaperScene extends SceneMessage {
  width: number;
  height: number;
  safeTop: number;
}

const intIn = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null;

/** Clamps a requested size to the drawable range, keeping the aspect ratio. */
export function clampWallpaperSize(width: number, height: number): { width: number; height: number; scale: number } {
  const scale = Math.min(1, WALLPAPER_MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale), scale };
}

/** Scene message + size. Null for anything malformed (never throws). */
export function parseWallpaperScene(raw: unknown): WallpaperScene | null {
  const json = parseJsonMessage(raw);
  if (json === undefined || json === null || typeof json !== "object") return null;
  const scene = sceneFromJson(json);
  if (!scene) return null;
  const o = json as Record<string, unknown>;
  const w = intIn(o.width, WALLPAPER_MIN_SIDE, 20_000);
  const h = intIn(o.height, WALLPAPER_MIN_SIDE, 20_000);
  if (w === null || h === null) return null;
  const { width, height, scale } = clampWallpaperSize(w, h);
  const safeTop = Math.round((intIn(o.safeTop, 0, 2_000) ?? 0) * scale);
  return { ...scene, width, height, safeTop: Math.min(safeTop, Math.round(height * 0.2)) };
}

export function encodeWallpaperScene(msg: Omit<SceneMessageInput, "type"> & { width: number; height: number; safeTop: number }): string {
  return JSON.stringify({ type: "scene", ...msg });
}

/* Page → host --------------------------------------------------------- */

export type WallpaperResult =
  | { type: "wallpaper"; png: string; width: number; height: number }
  | { type: "wallpaper-frames"; frames: string[]; fps: number; pixel: boolean; width: number; height: number }
  | { type: "wallpaper-error"; message: string };

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
/** 60 MB of base64: far above a 4096-px PNG, but bounded. */
const MAX_PNG_CHARS = 60_000_000;

function isValidPngBase64(png: unknown): png is string {
  // PNG files start with \x89PNG, which is "iVBORw0KGgo" in base64.
  return (
    typeof png === "string" &&
    png.length >= 100 &&
    png.length <= MAX_PNG_CHARS &&
    png.startsWith("iVBORw0KGgo") &&
    png.length % 4 === 0 &&
    BASE64.test(png.slice(-64))
  );
}

/** Host side: validates what the page sent back. */
export function parseWallpaperResult(raw: unknown): WallpaperResult | null {
  if (typeof raw !== "string" || raw.length > MAX_PNG_CHARS + 4_000) return null;
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return null; }
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  if (o.type === "wallpaper-error") {
    return { type: "wallpaper-error", message: typeof o.message === "string" ? o.message.slice(0, 200) : "Could not create the image." };
  }
  if (o.type === "wallpaper-frames") {
    if (!Array.isArray(o.frames) || o.frames.length < 1 || o.frames.length > WALLPAPER_MAX_FRAMES) return null;
    let totalChars = 0;
    const frames: string[] = [];
    for (const f of o.frames) {
      if (!isValidPngBase64(f)) return null;
      totalChars += f.length;
      if (totalChars > MAX_PNG_CHARS) return null;
      frames.push(f);
    }
    const fps = intIn(o.fps, 1, 24);
    const width = intIn(o.width, 1, WALLPAPER_MAX_SIDE);
    const height = intIn(o.height, 1, WALLPAPER_MAX_SIDE);
    if (fps === null || width === null || height === null) return null;
    return { type: "wallpaper-frames", frames, fps, pixel: o.pixel === true, width, height };
  }
  if (o.type !== "wallpaper" || !isValidPngBase64(o.png)) return null;
  const width = intIn(o.width, 1, WALLPAPER_MAX_SIDE);
  const height = intIn(o.height, 1, WALLPAPER_MAX_SIDE);
  if (width === null || height === null) return null;
  return { type: "wallpaper", png: o.png, width, height };
}

/* Layout -------------------------------------------------------------- */

export interface Rect { x: number; y: number; w: number; h: number }

export interface WallpaperLayout {
  /** 1% of the width: the unit for type sizes and spacing. */
  u: number;
  scene: Rect;
  panel: Rect;
}

/**
 * Lock-screen layout: the top ~25% stays empty (clock, notifications), the scene sits in the middle,
 * and the text panel fills the lower part, stopping above the bottom ~9% (lock-screen shortcuts, gesture bar).
 */
export function wallpaperLayout(width: number, height: number, safeTop: number, sceneAspect: number): WallpaperLayout {
  const u = width / 100;
  const margin = 6 * u;
  const top = Math.max(Math.round(height * 0.25), Math.round(safeTop + 20 * u));
  const bottom = Math.round(height * 0.91);
  const gap = 4 * u;
  const minPanel = Math.min(height * 0.3, 70 * u);

  let w = width - 2 * margin;
  let h = w / sceneAspect;
  const maxSceneH = Math.max(height * 0.12, bottom - top - gap - minPanel);
  if (h > maxSceneH) { h = maxSceneH; w = h * sceneAspect; }
  const scene: Rect = { x: Math.round((width - w) / 2), y: top, w: Math.round(w), h: Math.round(h) };
  const panelY = scene.y + scene.h + gap;
  const panel: Rect = { x: Math.round(margin), y: Math.round(panelY), w: Math.round(width - 2 * margin), h: Math.max(0, Math.round(bottom - panelY)) };
  return { u, scene, panel };
}

/**
 * Which steps to list: unchecked first (in their order), then checked; at most `maxRows` rows in total,
 * with one row given to "+N more" when not everything fits. Never more than WALLPAPER_MAX_STEPS steps.
 */
export function pickWallpaperSteps(steps: Step[], maxRows: number): { shown: Step[]; more: number } {
  const ordered = [...steps.filter((s) => !s.done), ...steps.filter((s) => s.done)];
  const rows = Math.max(0, Math.floor(maxRows));
  let n = Math.min(WALLPAPER_MAX_STEPS, rows, ordered.length);
  if (n < ordered.length && n === rows && n > 0) n -= 1; // leave a row for "+N more"
  return { shown: ordered.slice(0, n), more: ordered.length - n };
}

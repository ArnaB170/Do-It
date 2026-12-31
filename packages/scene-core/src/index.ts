/**
 * @do-it/scene-core — platform-independent engine logic.
 * No React, DOM, GSAP or canvas: renderers (web, native) build on these outputs.
 */
export * from "./schema";
export { LIMITS, TRUNCATABLE_TEXT } from "./limits";
export { compile, checkExpr, checkInterpolated, evalExpr, num, interp, FUNCTIONS, VARIABLES, MAX_EXPR_LENGTH, MAX_EXPR_DEPTH, MAX_ABS_VALUE, type Vars } from "./expr";
export * from "./math";
export * from "./derive";
export { computeLayout, type LayoutSlot } from "./layouts";
export { computeCells, type Cell } from "./cells";
export { buildSlotLayers, type SlotInfo, type SlotLayer } from "./slots";
export { validateTheme, fallbackTheme, type ValidationResult } from "./validate";
export { FALLBACK_THEME } from "./fallback";
export { toPlainText, fillText, type TextValues } from "./text";
export { resolvePaint, solidPaint } from "./paint";
export * from "./drivers";
export { computeLinks, type LinkInfo } from "./links";
export { paceStatus, blockUrgency, timeLeft, formatTimeLeft, type PaceStatus, type BlockUrgency, type BlockUrgencyKind, type PaceTone, type PaceKind, type TimeLeft } from "./status";
export { parseSceneMessage, parseJsonMessage, sceneFromJson, encodeSceneMessage, EMBED_READY, EMBED_MAX_STEPS, EMBED_MAX_CHARS, type SceneMessage, type SceneMessageInput } from "./embed";
export { parseWallpaperScene, encodeWallpaperScene, parseWallpaperResult, wallpaperLayout, pickWallpaperSteps, clampWallpaperSize, WALLPAPER_EXPORT, WALLPAPER_EXPORT_SCENE, WALLPAPER_EXPORT_SCENE_FRAMES, WALLPAPER_MAX_FRAMES, WALLPAPER_MAX_SIDE, WALLPAPER_MIN_SIDE, WALLPAPER_MAX_STEPS, type WallpaperScene, type WallpaperResult, type WallpaperLayout, type Rect } from "./wallpaper";

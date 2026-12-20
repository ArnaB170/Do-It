/** Pure live-wallpaper state serialization and scene-export helpers (unit-tested in Node). */
import { isThemeId, type BuiltInThemeId } from "@do-it/data";
import { themes } from "@do-it/themes";
import { DEFAULT_FOCUS_PREFS, type FocusPrefs } from "./preferences-plan";
import { getThemeCatalogEntry } from "./theme-catalog-plan";
import { wallpaperMessage, type WallpaperTask } from "./wallpaper-request";

export const LIVE_SCENE_SIZE = { width: 960, height: 640, safeTop: 0 } as const;

const NATIVE_BUILT_IN_THEMES = new Set<string>([
  "bonsai",
  "night-skyline",
  "potion-jar",
  "constellation",
  "naruto-pain",
  "zoro-workout",
  "shadow-monarch",
  "lofi-desk",
]);

/** Returns true for future remote web-deployed themes so they animate on the lock screen via frame-loop capture with no APK rebuild. */
export function shouldCaptureAnimatedLiveScene(themeId: string): boolean {
  return isThemeId(themeId) && !NATIVE_BUILT_IN_THEMES.has(themeId);
}

export interface LiveWallpaperTaskInput extends WallpaperTask {
  id: string;
}

/** Theme background color from @do-it/themes, validated as a hex color. */
export function themeBackground(themeId: string): string {
  const id = isThemeId(themeId) ? themeId : "bonsai";
  if (!Object.prototype.hasOwnProperty.call(themes, id)) {
    const remote = getThemeCatalogEntry(id)?.background;
    return remote && /^#[0-9a-f]{3,8}$/i.test(remote) ? remote : "#0e0f11";
  }
  const raw = ((themes[id as BuiltInThemeId] as { meta?: { background?: unknown } }).meta ?? {}).background;
  return typeof raw === "string" && /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : "#0e0f11";
}

/** Serializes only task display data for the Android Live Wallpaper service (never user id/token/email). */
export function encodeLiveWallpaperState(task: LiveWallpaperTaskInput, now: Date, displayPrefs: FocusPrefs = DEFAULT_FOCUS_PREFS): string {
  const themeId = isThemeId(task.themeId) ? task.themeId : "bonsai";
  const startMs = new Date(task.deadlineStart).getTime();
  const endMs = new Date(task.deadlineEnd).getTime();
  const remoteColors = !NATIVE_BUILT_IN_THEMES.has(themeId)
    ? getThemeCatalogEntry(themeId)?.colors?.filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)).slice(0, 3)
    : undefined;
  return JSON.stringify({
    taskId: task.id,
    title: task.title.trim() || "Untitled task",
    themeId,
    background: themeBackground(themeId),
    deadlineStartMs: Number.isFinite(startMs) ? startMs : now.getTime(),
    deadlineEndMs: Number.isFinite(endMs) ? endMs : now.getTime(),
    steps: task.steps.map((s) => ({
      id: s.id,
      label: s.label,
      done: !!s.done,
      weight: typeof s.weight === "number" && Number.isFinite(s.weight) && s.weight > 0 ? s.weight : 1,
    })),
    updatedAtMs: now.getTime(),
    calmMode: !!displayPrefs.calmMode,
    gentleOverdue: !!displayPrefs.gentleOverdue,
    hideTimer: !!displayPrefs.hideTimer,
    lockScreenOnly: displayPrefs.liveWallpaperScope === "lock",
    ...(remoteColors && remoteColors.length > 0 ? { accentColors: remoteColors } : {}),
  });
}

/** Changes whenever the visual scene artwork needs to be re-rendered (ignores title/label-only edits). */
export function liveSceneSignature(task: Pick<LiveWallpaperTaskInput, "id" | "themeId" | "steps">): string {
  const themeId = isThemeId(task.themeId) ? task.themeId : "bonsai";
  const stepSig = task.steps.map((s) => `${s.id}:${s.done ? 1 : 0}:${s.weight ?? 1}`).join(",");
  return `${task.id}|${themeId}|${stepSig}`;
}

/** Message posted to /embed/wallpaper before WALLPAPER_EXPORT_SCENE. */
export function liveSceneMessage(task: LiveWallpaperTaskInput, now: Date): string {
  return wallpaperMessage(task, LIVE_SCENE_SIZE, now);
}

/** Builds the wallpaper message for the web page. Pure (no React Native imports), unit-tested. */
import { encodeWallpaperScene } from "@do-it/scene-core";
import { isThemeId } from "@do-it/data";

export interface ScreenMetrics { width: number; height: number; scale: number }

/** Physical pixel size of the whole screen (portrait), and the status-bar inset in pixels. */
export function wallpaperSize(screen: ScreenMetrics, insetTopDp: number) {
  const w = Math.round(Math.min(screen.width, screen.height) * screen.scale);
  const h = Math.round(Math.max(screen.width, screen.height) * screen.scale);
  return { width: w, height: h, safeTop: Math.round(insetTopDp * screen.scale) };
}

export interface WallpaperTask {
  themeId: string;
  title: string;
  deadlineStart: string;
  deadlineEnd: string;
  steps: { id: string; label: string; done: boolean; weight?: number }[];
}

/** Scene data only: no user id, token or email ever goes to the page. Unknown themes use Bonsai. */
export function wallpaperMessage(task: WallpaperTask, size: ReturnType<typeof wallpaperSize>, now: Date): string {
  return encodeWallpaperScene({
    themeId: isThemeId(task.themeId) ? task.themeId : "bonsai",
    title: task.title,
    steps: task.steps.map((s) => ({ id: s.id, label: s.label, done: s.done, ...(s.weight !== undefined ? { weight: s.weight } : {}) })),
    deadline: { start: task.deadlineStart, end: task.deadlineEnd },
    now: now.getTime(),
    ...size,
  });
}

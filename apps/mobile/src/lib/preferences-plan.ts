/** Pure calm/focus display preferences (framework-free, unit-tested in Node). */

export type LiveWallpaperScope = "lock" | "both";

export interface FocusPrefs {
  calmMode: boolean;
  gentleOverdue: boolean;
  hideTimer: boolean;
  liveWallpaperScope: LiveWallpaperScope;
}

export const DEFAULT_FOCUS_PREFS: FocusPrefs = {
  calmMode: false,
  gentleOverdue: true,
  hideTimer: false,
  liveWallpaperScope: "both",
};

export function parseFocusPrefs(raw: string | null): FocusPrefs {
  if (!raw) return { ...DEFAULT_FOCUS_PREFS };
  try {
    const json = JSON.parse(raw) as Partial<FocusPrefs> | null;
    if (!json || typeof json !== "object") return { ...DEFAULT_FOCUS_PREFS };
    return {
      calmMode: typeof json.calmMode === "boolean" ? json.calmMode : DEFAULT_FOCUS_PREFS.calmMode,
      gentleOverdue: typeof json.gentleOverdue === "boolean" ? json.gentleOverdue : DEFAULT_FOCUS_PREFS.gentleOverdue,
      hideTimer: typeof json.hideTimer === "boolean" ? json.hideTimer : DEFAULT_FOCUS_PREFS.hideTimer,
      liveWallpaperScope: json.liveWallpaperScope === "lock" || json.liveWallpaperScope === "both"
        ? json.liveWallpaperScope
        : DEFAULT_FOCUS_PREFS.liveWallpaperScope,
    };
  } catch {
    return { ...DEFAULT_FOCUS_PREFS };
  }
}

export function serializeFocusPrefs(prefs: FocusPrefs): string {
  return JSON.stringify({
    calmMode: !!prefs.calmMode,
    gentleOverdue: !!prefs.gentleOverdue,
    hideTimer: !!prefs.hideTimer,
    liveWallpaperScope: prefs.liveWallpaperScope === "lock" ? "lock" : "both",
  });
}

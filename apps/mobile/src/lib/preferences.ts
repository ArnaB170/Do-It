import { useSyncExternalStore } from "react";
import * as SecureStore from "expo-secure-store";
import { updateLivePrefsAsync } from "../../modules/doit-wallpaper";
import { DEFAULT_FOCUS_PREFS, parseFocusPrefs, serializeFocusPrefs, type FocusPrefs } from "./preferences-plan";

const FOCUS_PREFS_KEY = "doit_focus_prefs";

let cachedPrefs: FocusPrefs = { ...DEFAULT_FOCUS_PREFS };
let loaded = false;
let initPromise: Promise<void> | null = null;
let snapshot: { prefs: FocusPrefs; loaded: boolean } = { prefs: cachedPrefs, loaded };
const listeners = new Set<() => void>();

function setSnapshot(next: FocusPrefs, isLoaded: boolean) {
  cachedPrefs = next;
  loaded = isLoaded;
  snapshot = { prefs: cachedPrefs, loaded };
  listeners.forEach((l) => l());
}

export function useFocusPrefs(): { prefs: FocusPrefs; loaded: boolean } {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    () => snapshot,
    () => snapshot,
  );
}

export function getFocusPrefs(): FocusPrefs {
  return cachedPrefs;
}

export function initFocusPrefs(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const raw = await SecureStore.getItemAsync(FOCUS_PREFS_KEY);
        setSnapshot(parseFocusPrefs(raw), true);
      } catch {
        setSnapshot(cachedPrefs, true);
      }
    })();
  }
  return initPromise;
}

export async function updateFocusPrefs(patch: Partial<FocusPrefs>): Promise<FocusPrefs> {
  await initFocusPrefs();
  const next: FocusPrefs = {
    calmMode: patch.calmMode ?? cachedPrefs.calmMode,
    gentleOverdue: patch.gentleOverdue ?? cachedPrefs.gentleOverdue,
    hideTimer: patch.hideTimer ?? cachedPrefs.hideTimer,
    liveWallpaperScope: patch.liveWallpaperScope ?? cachedPrefs.liveWallpaperScope,
  };
  setSnapshot(next, true);
  try {
    await SecureStore.setItemAsync(FOCUS_PREFS_KEY, serializeFocusPrefs(next));
  } catch {
    /* keep in-memory state if SecureStore fails */
  }
  updateLivePrefsAsync(
    next.calmMode,
    next.gentleOverdue,
    next.hideTimer,
    next.liveWallpaperScope === "lock",
  ).catch(() => {});
  return next;
}

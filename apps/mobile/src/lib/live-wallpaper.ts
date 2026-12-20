import { useSyncExternalStore } from "react";
import {
  clearLiveWallpaperAsync,
  getPinnedTaskId,
  isLiveWallpaperActive,
  isLiveWallpaperSupported,
  openLiveWallpaperPickerAsync,
  saveLiveSceneFramesAsync,
  saveLiveSceneImageAsync,
  saveLiveStateAsync,
} from "../../modules/doit-wallpaper";
import { encodeLiveWallpaperState, type LiveWallpaperTaskInput } from "./live-wallpaper-state";
import { getFocusPrefs } from "./preferences";
import { removeFile, writePng } from "./save-wallpaper";

let pinnedTaskId: string | null = getPinnedTaskId();
const listeners = new Set<() => void>();

function setPinned(id: string | null) {
  if (pinnedTaskId === id) return;
  pinnedTaskId = id;
  listeners.forEach((l) => l());
}

export function usePinnedLiveTaskId(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    () => pinnedTaskId,
    () => pinnedTaskId,
  );
}

export function refreshPinnedLiveTaskId(): string | null {
  const id = getPinnedTaskId();
  setPinned(id);
  return id;
}

export { isLiveWallpaperSupported, isLiveWallpaperActive };

export async function pinLiveWallpaperTask(task: LiveWallpaperTaskInput): Promise<void> {
  if (!isLiveWallpaperSupported()) return;
  await saveLiveStateAsync(encodeLiveWallpaperState(task, new Date(), getFocusPrefs()));
  setPinned(task.id);
}

export async function syncPinnedLiveWallpaperState(task: LiveWallpaperTaskInput): Promise<void> {
  if (!isLiveWallpaperSupported() || pinnedTaskId !== task.id) return;
  await saveLiveStateAsync(encodeLiveWallpaperState(task, new Date(), getFocusPrefs()));
}

export async function savePinnedLiveScenePng(taskId: string, base64Png: string): Promise<boolean> {
  if (!isLiveWallpaperSupported()) return false;
  const file = await writePng(base64Png);
  try {
    return await saveLiveSceneImageAsync(file.uri, taskId);
  } finally {
    removeFile(file.uri);
  }
}

export async function savePinnedLiveSceneFrames(
  taskId: string,
  base64Frames: string[],
  fps: number,
  pixel: boolean,
): Promise<boolean> {
  if (!isLiveWallpaperSupported() || base64Frames.length === 0) return false;
  const uris: string[] = [];
  try {
    for (const b64 of base64Frames) {
      const f = await writePng(b64);
      uris.push(f.uri);
    }
    return await saveLiveSceneFramesAsync(uris, taskId, fps, pixel);
  } finally {
    for (const u of uris) removeFile(u);
  }
}

export async function unpinLiveWallpaperTask(): Promise<void> {
  if (!isLiveWallpaperSupported()) return;
  await clearLiveWallpaperAsync();
  setPinned(null);
}

export async function openLiveWallpaperPicker(): Promise<void> {
  await openLiveWallpaperPickerAsync();
}

/**
 * DoitWallpaper: sets the lock/home screen wallpaper and powers Do-It's Android Live Wallpaper
 * (local Expo module, see android/).
 *
 * The native code exists only in the installed Android app (APK / development build). In Expo Go and on
 * iOS the module is missing, availability checks return false, and the app falls back to saving images
 * to the gallery.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type WallpaperTarget = "lock" | "home" | "both";

interface NativeDoitWallpaper {
  isSupported(): boolean;
  isLiveWallpaperSupported(): boolean;
  isLiveWallpaperActive(): boolean;
  getPinnedTaskId(): string | null;
  setWallpaperAsync(fileUri: string, target: WallpaperTarget): Promise<boolean>;
  saveLiveStateAsync(stateJson: string): Promise<boolean>;
  updateLivePrefsAsync(calmMode: boolean, gentleOverdue: boolean, hideTimer: boolean, lockScreenOnly: boolean): Promise<boolean>;
  saveLiveSceneImageAsync(fileUri: string, taskId: string): Promise<boolean>;
  saveLiveSceneFramesAsync(fileUris: string[], taskId: string, fps: number, pixel: boolean): Promise<boolean>;
  clearLiveWallpaperAsync(): Promise<boolean>;
  openLiveWallpaperPickerAsync(): Promise<boolean>;
}

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeDoitWallpaper>("DoitWallpaper") : null;

export function isWallpaperModuleAvailable(): boolean {
  if (!native) return false;
  try { return native.isSupported(); } catch { return false; }
}

export function isLiveWallpaperSupported(): boolean {
  if (!native) return false;
  try { return native.isLiveWallpaperSupported(); } catch { return false; }
}

export function isLiveWallpaperActive(): boolean {
  if (!native) return false;
  try { return native.isLiveWallpaperActive(); } catch { return false; }
}

export function getPinnedTaskId(): string | null {
  if (!native) return null;
  try { return native.getPinnedTaskId() ?? null; } catch { return null; }
}

export async function setWallpaperAsync(fileUri: string, target: WallpaperTarget): Promise<void> {
  if (!native) throw new Error("Setting the wallpaper directly needs the installed Do-It app.");
  await native.setWallpaperAsync(fileUri, target);
}

export async function saveLiveStateAsync(stateJson: string): Promise<void> {
  if (!native) return;
  await native.saveLiveStateAsync(stateJson);
}

export async function updateLivePrefsAsync(
  calmMode: boolean,
  gentleOverdue: boolean,
  hideTimer: boolean,
  lockScreenOnly: boolean,
): Promise<void> {
  if (!native) return;
  await native.updateLivePrefsAsync(calmMode, gentleOverdue, hideTimer, lockScreenOnly);
}

export async function saveLiveSceneImageAsync(fileUri: string, taskId: string): Promise<boolean> {
  if (!native) return false;
  return await native.saveLiveSceneImageAsync(fileUri, taskId);
}

export async function saveLiveSceneFramesAsync(
  fileUris: string[],
  taskId: string,
  fps: number,
  pixel: boolean,
): Promise<boolean> {
  if (!native) return false;
  return await native.saveLiveSceneFramesAsync(fileUris, taskId, fps, pixel);
}

export async function clearLiveWallpaperAsync(): Promise<void> {
  if (!native) return;
  await native.clearLiveWallpaperAsync();
}

export async function openLiveWallpaperPickerAsync(): Promise<void> {
  if (!native) throw new Error("Live wallpaper requires the installed Android Do-It app.");
  await native.openLiveWallpaperPickerAsync();
}

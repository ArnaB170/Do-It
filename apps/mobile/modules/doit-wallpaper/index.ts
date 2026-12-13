/**
 * DoitWallpaper: sets the lock/home screen wallpaper on Android (local Expo module, see android/).
 *
 * The native code exists only in the installed Android app (APK / development build). In Expo Go and on
 * iOS the module is missing, `isWallpaperModuleAvailable()` is false, and the app falls back to saving
 * the image to the gallery.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type WallpaperTarget = "lock" | "home" | "both";

interface NativeDoitWallpaper {
  isSupported(): boolean;
  setWallpaperAsync(fileUri: string, target: WallpaperTarget): Promise<boolean>;
}

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeDoitWallpaper>("DoitWallpaper") : null;

export function isWallpaperModuleAvailable(): boolean {
  if (!native) return false;
  try { return native.isSupported(); } catch { return false; }
}

export async function setWallpaperAsync(fileUri: string, target: WallpaperTarget): Promise<void> {
  if (!native) throw new Error("Setting the wallpaper directly needs the installed Do-It app.");
  await native.setWallpaperAsync(fileUri, target);
}

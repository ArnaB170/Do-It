/**
 * Writes the PNG to the app cache and saves it to the gallery (write-only permission), falling back to
 * the share sheet when the gallery isn't available (e.g. a permission or Expo Go limitation).
 */
import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";

export type SaveOutcome =
  | { kind: "gallery" }
  | { kind: "shared" }
  | { kind: "denied"; canAskAgain: boolean; fileUri: string }
  | { kind: "failed"; message: string };

export async function writePng(base64: string): Promise<File> {
  const file = new File(Paths.cache, `do-it-wallpaper-${Date.now()}.png`);
  await file.write(base64, { encoding: "base64" });
  return file;
}

export async function shareFile(uri: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Save or set as wallpaper", UTI: "public.png" });
  return true;
}

export async function saveWallpaper(base64: string): Promise<SaveOutcome> {
  let file: File;
  try {
    file = await writePng(base64);
  } catch {
    return { kind: "failed", message: "Couldn't write the image to storage." };
  }

  let galleryError: unknown = null;
  try {
    // Write-only: the app never asks to read your photos. Android 13+: photos only.
    const perm = await MediaLibrary.requestPermissionsAsync(true, Platform.OS === "android" ? ["photo"] : undefined);
    if (!perm.granted) return { kind: "denied", canAskAgain: perm.canAskAgain, fileUri: file.uri };
    await MediaLibrary.Asset.create(file.uri);
    cleanup(file);
    return { kind: "gallery" };
  } catch (e) {
    galleryError = e;
  }

  // Gallery unavailable here: offer the share sheet instead (user can pick "Save to device" / Photos / Set as).
  try {
    if (await shareFile(file.uri)) return { kind: "shared" };
  } catch { /* fall through */ }
  return { kind: "failed", message: galleryError instanceof Error ? galleryError.message : "Couldn't save the image." };
}

function cleanup(file: File) {
  try { if (file.exists) file.delete(); } catch { /* cache is cleared by the OS anyway */ }
}

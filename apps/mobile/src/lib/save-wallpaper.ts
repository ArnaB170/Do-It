/**
 * Wallpaper file handling: write the PNG to the app cache, save it to the gallery (write-only permission),
 * or fall back to the share sheet when the gallery isn't available (e.g. a permission or Expo Go limitation).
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

let fileSeq = 0;

export async function writePng(base64: string): Promise<File> {
  const file = new File(Paths.cache, `do-it-wallpaper-${Date.now()}-${++fileSeq}.png`);
  await file.write(base64, { encoding: "base64" });
  return file;
}

export function removeFile(uri: string) {
  try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* the OS clears the cache anyway */ }
}

export async function shareFile(uri: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Save or set as wallpaper", UTI: "public.png" });
  return true;
}

/** Saves an already-written PNG to the gallery; falls back to the share sheet if the gallery fails. */
export async function saveFileToGallery(uri: string): Promise<SaveOutcome> {
  let galleryError: unknown = null;
  try {
    // Write-only: the app never asks to read your photos. Android 13+: photos only.
    const perm = await MediaLibrary.requestPermissionsAsync(true, Platform.OS === "android" ? ["photo"] : undefined);
    if (!perm.granted) return { kind: "denied", canAskAgain: perm.canAskAgain, fileUri: uri };
    await MediaLibrary.Asset.create(uri);
    removeFile(uri);
    return { kind: "gallery" };
  } catch (e) {
    galleryError = e;
  }
  // Gallery unavailable here: offer the share sheet instead (user can pick "Save to device" / Photos / Set as).
  try {
    if (await shareFile(uri)) return { kind: "shared" };
  } catch { /* fall through */ }
  return { kind: "failed", message: galleryError instanceof Error ? galleryError.message : "Couldn't save the image." };
}

import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Dimensions, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { EMBED_READY, WALLPAPER_EXPORT, parseWallpaperResult } from "@do-it/scene-core";
import { embedTarget } from "@/lib/embed-url";
import { fromTarget, lockedWebViewProps } from "@/lib/locked-webview";
import { wallpaperMessage, wallpaperSize, type WallpaperTask } from "@/lib/wallpaper-request";
import { removeFile, saveFileToGallery, shareFile, writePng, type SaveOutcome } from "@/lib/save-wallpaper";
import { isWallpaperModuleAvailable, setWallpaperAsync, type WallpaperTarget } from "../../modules/doit-wallpaper";
import { Button } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

const TARGET = embedTarget(process.env.EXPO_PUBLIC_WEB_URL);
const TIMEOUT_MS = 30_000;

type Phase = "idle" | "drawing" | "choose" | "saving";

const HOW_TO = Platform.select({
  android: "Open your Gallery or Google Photos, open the image, tap ⋮ (or Use as / Set as), choose Wallpaper, then Lock screen.",
  ios: "Open Photos, open the image, tap Share, choose Use as Wallpaper, then set it for the Lock Screen.",
  default: "Open the image in your gallery and set it as your lock screen wallpaper.",
});

/**
 * "Save as wallpaper": draws the task in a hidden, locked-down WebView (/embed/wallpaper), receives a PNG,
 * then either sets it directly as the lock/home screen (installed Android app, native DoitWallpaper module)
 * or saves it to the gallery, with the share sheet as fallback (Expo Go, iOS).
 */
export function WallpaperButton({ task, onError }: { task: WallpaperTask; onError: (m: string) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [run, setRun] = useState(0);
  const ref = useRef<WebView<{}>>(null); // WebView<{}>: the default generic collapses props to never in TS 6
  const taskRef = useRef(task);
  taskRef.current = task;
  const insets = useSafeAreaInsets();
  const done = useRef(false);

  // Give up if the page doesn't answer in time (offline, page not deployed yet…).
  useEffect(() => {
    if (phase !== "drawing") return;
    const id = setTimeout(() => finish(null, "Couldn't create the wallpaper. Check your connection and try again."), TIMEOUT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, run]);

  const start = () => {
    if (!TARGET) { onError("Wallpapers need EXPO_PUBLIC_WEB_URL in apps/mobile/.env."); return; }
    done.current = false;
    setRun((n) => n + 1);
    setPhase("drawing");
  };

  const [fileUri, setFileUri] = useState<string | null>(null);

  async function finish(png: string | null, error?: string) {
    if (done.current) return;
    done.current = true;
    if (!png) { setPhase("idle"); onError(error ?? "Couldn't create the wallpaper."); return; }
    let uri: string;
    try {
      uri = (await writePng(png)).uri;
    } catch {
      setPhase("idle");
      onError("Couldn't write the image to storage.");
      return;
    }
    // Installed Android app: offer to set it directly. Expo Go / iOS: save to the gallery.
    if (isWallpaperModuleAvailable()) {
      setFileUri(uri);
      setPhase("choose");
    } else {
      await toGallery(uri);
    }
  }

  async function setAs(target: WallpaperTarget) {
    if (!fileUri) return;
    const uri = fileUri;
    setPhase("saving");
    try {
      await setWallpaperAsync(uri, target);
      setPhase("idle");
      removeFile(uri);
      const where = target === "lock" ? "Lock screen" : target === "home" ? "Home screen" : "Lock and home screen";
      Alert.alert(`${where} updated`, "Lock your phone to see it. Save it again whenever you want a fresh one.");
    } catch (e) {
      setPhase("idle");
      Alert.alert(
        "Couldn't set the wallpaper",
        `${e instanceof Error ? e.message : "Something went wrong."} You can save the image to your gallery and set it from there instead.`,
        [
          { text: "Cancel", style: "cancel", onPress: () => removeFile(uri) },
          { text: "Save to gallery", onPress: () => { void toGallery(uri); } },
        ],
      );
    }
  }

  async function toGallery(uri: string) {
    setPhase("saving");
    const out: SaveOutcome = await saveFileToGallery(uri);
    setPhase("idle");
    if (out.kind === "gallery") {
      Alert.alert("Saved to your gallery", HOW_TO);
    } else if (out.kind === "shared") {
      Alert.alert("Wallpaper ready", `If you saved it from the share sheet: ${HOW_TO}`);
    } else if (out.kind === "denied") {
      Alert.alert(
        "Photo access needed",
        "Do-It needs permission to add the image to your gallery. It never reads your photos. You can also share the image instead.",
        [
          { text: "Cancel", style: "cancel" },
          ...(out.canAskAgain ? [] : [{ text: "Open settings", onPress: () => { Linking.openSettings().catch(() => {}); } }]),
          { text: "Share instead", onPress: () => { shareFile(out.fileUri).catch(() => onError("Couldn't open the share sheet.")); } },
        ],
      );
    } else {
      onError(out.message);
    }
  }

  const cancelChoice = () => {
    if (fileUri) removeFile(fileUri);
    setFileUri(null);
    setPhase("idle");
  };

  const onMessage = (e: WebViewMessageEvent) => {
    if (!TARGET || !fromTarget(e.nativeEvent.url, TARGET)) return;
    const data = e.nativeEvent.data;
    if (data === EMBED_READY) {
      const screen = Dimensions.get("screen");
      const size = wallpaperSize(screen, insets.top);
      ref.current?.postMessage(wallpaperMessage(taskRef.current, size, new Date()));
      ref.current?.postMessage(WALLPAPER_EXPORT);
      return;
    }
    const res = parseWallpaperResult(data);
    if (!res) return;
    if (res.type === "wallpaper") void finish(res.png);
    else void finish(null, res.message);
  };

  const busy = phase !== "idle";
  const screen = Dimensions.get("window");

  return (
    <>
      <Button
        label="Save as wallpaper"
        variant="secondary"
        onPress={start}
        loading={busy}
        icon={<Feather name="smartphone" size={16} color={colors.text} />}
        accessibilityHint="Creates a lock screen image of this task and saves it to your gallery"
      />
      <Modal visible={busy} transparent animationType="fade" statusBarTranslucent onRequestClose={phase === "choose" ? cancelChoice : () => {}}>
        <View style={styles.backdrop}>
          {phase === "drawing" && TARGET && (
            // Hidden renderer: full window size so the page lays out normally, but invisible and untouchable.
            <View pointerEvents="none" style={[styles.hidden, { width: screen.width, height: screen.height }]}>
              <WebView
                key={run}
                ref={ref}
                source={{ uri: `${TARGET.origin}/embed/wallpaper` }}
                {...lockedWebViewProps(TARGET)}
                onMessage={onMessage}
                onError={() => finish(null, "Couldn't reach the website. Check your connection and try again.")}
                onHttpError={() => finish(null, "The wallpaper page isn't available. Has it been deployed?")}
                onContentProcessDidTerminate={() => finish(null, "Ran out of memory while drawing. Try again.")}
                onRenderProcessGone={() => finish(null, "Ran out of memory while drawing. Try again.")}
                style={{ backgroundColor: "transparent" }}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
              />
            </View>
          )}
          {phase === "choose" ? (
            <View style={styles.sheet} accessibilityViewIsModal>
              <Text style={styles.sheetTitle}>Set as wallpaper</Text>
              <Text style={styles.sheetSub}>Your task image is ready.</Text>
              <Choice icon="lock" label="Lock screen" primary onPress={() => setAs("lock")} />
              <Choice icon="home" label="Home screen" onPress={() => setAs("home")} />
              <Choice icon="layers" label="Lock and home screen" onPress={() => setAs("both")} />
              <Choice icon="image" label="Save to gallery" onPress={() => { const u = fileUri; if (u) void toGallery(u); }} />
              <Pressable onPress={cancelChoice} accessibilityRole="button" style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.7 }]}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.cardText}>{phase === "saving" ? "Saving…" : "Creating wallpaper…"}</Text>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

function Choice({ icon, label, onPress, primary }: { icon: "lock" | "home" | "layers" | "image"; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.choice, primary && styles.choicePrimary, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }]}
    >
      <Feather name={icon} size={18} color={primary ? colors.accentInk : colors.text} />
      <Text style={[styles.choiceText, primary && { color: colors.accentInk }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  hidden: { position: "absolute", left: 0, top: 0, opacity: 0 },
  card: {
    flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.elevated,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, paddingVertical: space.lg, paddingHorizontal: space.xl,
  },
  cardText: { color: colors.text, fontSize: font.size.md, fontWeight: "500" },
  sheet: {
    position: "absolute", left: 0, right: 0, bottom: 0, gap: space.sm,
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6,
    borderWidth: 1, borderColor: colors.border, padding: space.xl, paddingBottom: space.xxl + space.lg,
  },
  sheetTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: "700" },
  sheetSub: { color: colors.text2, fontSize: font.size.sm, marginBottom: space.sm },
  choice: {
    flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: space.lg,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated,
  },
  choicePrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  choiceText: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  cancel: { alignItems: "center", justifyContent: "center", minHeight: 48, marginTop: space.xs },
  cancelText: { color: colors.text2, fontSize: font.size.md, fontWeight: "500" },
});

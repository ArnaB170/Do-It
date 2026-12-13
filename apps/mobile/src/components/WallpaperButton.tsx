import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Dimensions, Linking, Modal, Platform, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { EMBED_READY, WALLPAPER_EXPORT, parseWallpaperResult } from "@do-it/scene-core";
import { embedTarget } from "@/lib/embed-url";
import { fromTarget, lockedWebViewProps } from "@/lib/locked-webview";
import { wallpaperMessage, wallpaperSize, type WallpaperTask } from "@/lib/wallpaper-request";
import { saveWallpaper, shareFile } from "@/lib/save-wallpaper";
import { Button } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

const TARGET = embedTarget(process.env.EXPO_PUBLIC_WEB_URL);
const TIMEOUT_MS = 30_000;

type Phase = "idle" | "drawing" | "saving";

const HOW_TO = Platform.select({
  android: "Open your Gallery or Google Photos, open the image, tap ⋮ (or Use as / Set as), choose Wallpaper, then Lock screen.",
  ios: "Open Photos, open the image, tap Share, choose Use as Wallpaper, then set it for the Lock Screen.",
  default: "Open the image in your gallery and set it as your lock screen wallpaper.",
});

/**
 * "Save as wallpaper": draws the task in a hidden, locked-down WebView (/embed/wallpaper), receives a PNG,
 * and saves it to the gallery (or offers the share sheet).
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

  async function finish(png: string | null, error?: string) {
    if (done.current) return;
    done.current = true;
    if (!png) { setPhase("idle"); onError(error ?? "Couldn't create the wallpaper."); return; }
    setPhase("saving");
    const out = await saveWallpaper(png);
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
      <Modal visible={busy} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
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
          <View style={styles.card} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.cardText}>{phase === "saving" ? "Saving…" : "Creating wallpaper…"}</Text>
          </View>
        </View>
      </Modal>
    </>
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
});

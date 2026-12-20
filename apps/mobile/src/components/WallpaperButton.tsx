import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Dimensions, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { EMBED_READY, WALLPAPER_EXPORT, WALLPAPER_EXPORT_SCENE, WALLPAPER_EXPORT_SCENE_FRAMES, parseWallpaperResult } from "@do-it/scene-core";
import { embedTarget } from "@/lib/embed-url";
import { fromTarget, lockedWebViewProps } from "@/lib/locked-webview";
import { wallpaperMessage, wallpaperSize } from "@/lib/wallpaper-request";
import { liveSceneMessage, liveSceneSignature, shouldCaptureAnimatedLiveScene, type LiveWallpaperTaskInput } from "@/lib/live-wallpaper-state";
import { updateFocusPrefs, useFocusPrefs } from "@/lib/preferences";
import type { LiveWallpaperScope } from "@/lib/preferences-plan";
import {
  isLiveWallpaperActive,
  isLiveWallpaperSupported,
  openLiveWallpaperPicker,
  pinLiveWallpaperTask,
  savePinnedLiveSceneFrames,
  savePinnedLiveScenePng,
  syncPinnedLiveWallpaperState,
  unpinLiveWallpaperTask,
  usePinnedLiveTaskId,
} from "@/lib/live-wallpaper";
import { removeFile, saveFileToGallery, shareFile, writePng, type SaveOutcome } from "@/lib/save-wallpaper";
import { isWallpaperModuleAvailable, setWallpaperAsync, type WallpaperTarget } from "../../modules/doit-wallpaper";
import { Button, Card } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

const TARGET = embedTarget(process.env.EXPO_PUBLIC_WEB_URL);
const TIMEOUT_MS = 30_000;
const SCENE_TIMEOUT_MS = 15_000;

type Phase = "idle" | "drawing" | "choose" | "choose-live" | "saving" | "pinning";

const HOW_TO = Platform.select({
  android: "Open your Gallery or Google Photos, open the image, tap ⋮ (or Use as / Set as), choose Wallpaper, then Lock screen.",
  ios: "Open Photos, open the image, tap Share, choose Use as Wallpaper, then set it for the Lock Screen.",
  default: "Open the image in your gallery and set it as your lock screen wallpaper.",
});

/**
 * Live wallpaper controls (on installed Android APK) plus "Save static image" / "Save as wallpaper":
 * draws the task in a hidden, locked-down WebView (/embed/wallpaper), receives a PNG, and sets or saves it.
 */
export function WallpaperButton({ task, onError, onInfo }: { task: LiveWallpaperTaskInput; onError: (m: string) => void; onInfo?: (m: string) => void }) {
  const liveSupported = isLiveWallpaperSupported();
  const pinnedId = usePinnedLiveTaskId();
  const isPinned = liveSupported && pinnedId === task.id;
  const { prefs } = useFocusPrefs();
  const [liveActive, setLiveActive] = useState(() => (liveSupported ? isLiveWallpaperActive() : false));

  const [phase, setPhase] = useState<Phase>("idle");
  const [run, setRun] = useState(0);
  const ref = useRef<WebView<{}>>(null); // WebView<{}>: the default generic collapses props to never in TS 6
  const taskRef = useRef(task);
  taskRef.current = task;
  const insets = useSafeAreaInsets();
  const done = useRef(false);

  // Background scene-only capture for the Android Live Wallpaper service.
  const [sceneJob, setSceneJob] = useState<{ run: number; task: LiveWallpaperTaskInput } | null>(null);
  const sceneRef = useRef<WebView<{}>>(null);
  const sceneResolveRef = useRef<(() => void) | null>(null);
  const lastCapturedSig = useRef<string | null>(null);

  const sceneSig = liveSceneSignature(task);

  useEffect(() => {
    if (!liveSupported) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") setLiveActive(isLiveWallpaperActive());
    });
    return () => sub.remove();
  }, [liveSupported]);

  // Immediately keep pinned live wallpaper countdown/steps/title state in sync.
  useEffect(() => {
    if (!isPinned) return;
    syncPinnedLiveWallpaperState(taskRef.current).catch(() => {});
  }, [isPinned, task.title, task.themeId, task.deadlineStart, task.deadlineEnd, sceneSig]);

  // Silently refresh the live wallpaper's scene artwork when step completion or theme changes.
  useEffect(() => {
    if (!isPinned || !TARGET) return;
    if (lastCapturedSig.current === sceneSig) return;
    const timer = setTimeout(() => {
      lastCapturedSig.current = sceneSig;
      setSceneJob((prev) => ({ run: (prev?.run ?? 0) + 1, task: taskRef.current }));
    }, 800);
    return () => clearTimeout(timer);
  }, [isPinned, sceneSig]);

  // Timeout guard for full static wallpaper export.
  useEffect(() => {
    if (phase !== "drawing") return;
    const id = setTimeout(() => finish(null, "Couldn't create the wallpaper. Check your connection and try again."), TIMEOUT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, run]);

  // Timeout guard for scene-only export.
  useEffect(() => {
    if (!sceneJob) return;
    const id = setTimeout(() => {
      setSceneJob(null);
      sceneResolveRef.current?.();
      sceneResolveRef.current = null;
    }, SCENE_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [sceneJob]);

  const startStatic = () => {
    if (!TARGET) { onError("Wallpapers need EXPO_PUBLIC_WEB_URL in apps/mobile/.env."); return; }
    setSceneJob(null);
    sceneResolveRef.current?.();
    sceneResolveRef.current = null;
    done.current = false;
    setRun((n) => n + 1);
    setPhase("drawing");
  };

  const captureSceneNow = (targetTask: LiveWallpaperTaskInput): Promise<void> => {
    if (!TARGET) return Promise.resolve();
    lastCapturedSig.current = liveSceneSignature(targetTask);
    return new Promise((resolve) => {
      sceneResolveRef.current?.();
      sceneResolveRef.current = resolve;
      setSceneJob((prev) => ({ run: (prev?.run ?? 0) + 1, task: targetTask }));
    });
  };

  const useAsLiveWallpaper = async (scope: LiveWallpaperScope) => {
    setPhase("pinning");
    try {
      await updateFocusPrefs({ liveWallpaperScope: scope });
      await pinLiveWallpaperTask(taskRef.current);
      await captureSceneNow(taskRef.current);
      setPhase("idle");
      const active = isLiveWallpaperActive();
      setLiveActive(active);
      if (active) {
        onInfo?.(scope === "lock" ? "Live wallpaper updated (lock screen only)." : "Live wallpaper updated (home & lock screen).");
      } else {
        await openLiveWallpaperPicker();
        setLiveActive(isLiveWallpaperActive());
      }
    } catch (e) {
      setPhase("idle");
      onError(e instanceof Error ? e.message : "Could not pin this task as live wallpaper.");
    }
  };

  const toggleLiveScope = async () => {
    const nextScope: LiveWallpaperScope = prefs.liveWallpaperScope === "lock" ? "both" : "lock";
    await updateFocusPrefs({ liveWallpaperScope: nextScope });
    onInfo?.(nextScope === "lock" ? "Live wallpaper set to lock screen only." : "Live wallpaper set to home & lock screen.");
  };

  const openPicker = async () => {
    try {
      await openLiveWallpaperPicker();
      setLiveActive(isLiveWallpaperActive());
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not open the live wallpaper picker.");
    }
  };

  const unpin = async () => {
    try {
      await unpinLiveWallpaperTask();
      lastCapturedSig.current = null;
      onInfo?.("Live wallpaper unpinned.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not unpin the live wallpaper.");
    }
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
    else if (res.type === "wallpaper-error") void finish(null, res.message);
  };

  const onSceneMessage = (e: WebViewMessageEvent) => {
    if (!TARGET || !fromTarget(e.nativeEvent.url, TARGET) || !sceneJob) return;
    const data = e.nativeEvent.data;
    if (data === EMBED_READY) {
      sceneRef.current?.postMessage(liveSceneMessage(sceneJob.task, new Date()));
      sceneRef.current?.postMessage(
        shouldCaptureAnimatedLiveScene(sceneJob.task.themeId) ? WALLPAPER_EXPORT_SCENE_FRAMES : WALLPAPER_EXPORT_SCENE,
      );
      return;
    }
    const res = parseWallpaperResult(data);
    if (!res) return;
    const jobTaskId = sceneJob.task.id;
    setSceneJob(null);
    if (res.type === "wallpaper-frames") {
      savePinnedLiveSceneFrames(jobTaskId, res.frames, res.fps, res.pixel).catch(() => {}).finally(() => {
        sceneResolveRef.current?.();
        sceneResolveRef.current = null;
      });
    } else if (res.type === "wallpaper") {
      savePinnedLiveScenePng(jobTaskId, res.png).catch(() => {}).finally(() => {
        sceneResolveRef.current?.();
        sceneResolveRef.current = null;
      });
    } else {
      sceneResolveRef.current?.();
      sceneResolveRef.current = null;
    }
  };

  const failSceneJob = () => {
    setSceneJob(null);
    sceneResolveRef.current?.();
    sceneResolveRef.current = null;
  };

  const busy = phase !== "idle";
  const screen = Dimensions.get("window");

  return (
    <>
      {liveSupported ? (
        <View style={{ gap: space.sm }}>
          {isPinned ? (
            <Card style={styles.liveCard}>
              <View style={styles.liveHead}>
                <View style={styles.liveDot} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.liveTitle}>Live wallpaper pinned</Text>
                  <Text style={styles.liveSub}>
                    {liveActive
                      ? `${prefs.liveWallpaperScope === "lock" ? "Lock screen only" : "Home & lock screen"} · theme & steps update live.`
                      : "Tap Apply on phone to set Do-It as your live wallpaper."}
                  </Text>
                </View>
              </View>
              <View style={styles.scopePillRow}>
                {([
                  { key: "lock", label: "Lock screen only" },
                  { key: "both", label: "Home & lock" },
                ] as const).map((opt) => {
                  const selected = prefs.liveWallpaperScope === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => { if (!selected) void toggleLiveScope(); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={[styles.scopePill, selected && styles.scopePillActive]}
                    >
                      <Feather name={opt.key === "lock" ? "lock" : "layers"} size={13} color={selected ? colors.accent : colors.text2} />
                      <Text style={[styles.scopePillText, selected && styles.scopePillTextActive]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.liveActions}>
                <Button
                  label={liveActive ? "Wallpaper picker" : "Apply on phone"}
                  variant={liveActive ? "secondary" : "primary"}
                  onPress={openPicker}
                  icon={<Feather name="smartphone" size={16} color={liveActive ? colors.text : colors.accentInk} />}
                  style={{ flex: 1 }}
                />
                <Button label="Unpin" variant="ghost" onPress={unpin} />
              </View>
            </Card>
          ) : (
            <Button
              label="Use as live wallpaper"
              variant="secondary"
              onPress={() => setPhase("choose-live")}
              loading={phase === "pinning"}
              disabled={busy}
              icon={<Feather name="zap" size={16} color={colors.accent} />}
              accessibilityHint="Pins this task to Do-It's live Android wallpaper with a live animated theme, countdown and steps"
            />
          )}
          <Button
            label="Save static image"
            variant="secondary"
            onPress={startStatic}
            loading={phase === "drawing" || phase === "saving"}
            disabled={busy}
            icon={<Feather name="image" size={16} color={colors.text} />}
            accessibilityHint="Creates a static wallpaper image of this task"
          />
        </View>
      ) : (
        <Button
          label="Save as wallpaper"
          variant="secondary"
          onPress={startStatic}
          loading={busy}
          icon={<Feather name="smartphone" size={16} color={colors.text} />}
          accessibilityHint="Creates a lock screen image of this task and saves it to your gallery"
        />
      )}

      {sceneJob && TARGET && (
        <View pointerEvents="none" style={[styles.hidden, { width: screen.width, height: screen.height }]}>
          <WebView
            key={`scene-${sceneJob.run}`}
            ref={sceneRef}
            source={{ uri: `${TARGET.origin}/embed/wallpaper` }}
            {...lockedWebViewProps(TARGET)}
            onMessage={onSceneMessage}
            onError={failSceneJob}
            onHttpError={failSceneJob}
            onContentProcessDidTerminate={failSceneJob}
            onRenderProcessGone={failSceneJob}
            style={{ backgroundColor: "transparent" }}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          />
        </View>
      )}

      <Modal
        visible={busy}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={phase === "choose" ? cancelChoice : phase === "choose-live" ? () => setPhase("idle") : () => {}}
      >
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
          ) : phase === "choose-live" ? (
            <View style={styles.sheet} accessibilityViewIsModal>
              <Text style={styles.sheetTitle}>Where should the live wallpaper show?</Text>
              <Text style={styles.sheetSub}>The theme scene animates smoothly at 60fps. Lock-screen-only keeps your home screen calm and clean.</Text>
              <Choice icon="lock" label="Lock screen only (Recommended)" primary onPress={() => { void useAsLiveWallpaper("lock"); }} />
              <Choice icon="layers" label="Home & lock screen" onPress={() => { void useAsLiveWallpaper("both"); }} />
              <Pressable onPress={() => setPhase("idle")} accessibilityRole="button" style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.7 }]}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.cardText}>
                {phase === "saving" ? "Saving…" : phase === "pinning" ? "Preparing live wallpaper…" : "Creating wallpaper…"}
              </Text>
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
  liveCard: { gap: space.md, borderColor: "rgba(217,178,111,0.35)" },
  liveHead: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, marginTop: 6 },
  liveTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  liveSub: { color: colors.text2, fontSize: font.size.sm },
  scopePillRow: { flexDirection: "row", gap: space.sm },
  scopePill: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: space.xs + 2, paddingHorizontal: space.sm, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.elevated,
  },
  scopePillActive: { borderColor: colors.accent, backgroundColor: "rgba(217,178,111,0.12)" },
  scopePillText: { color: colors.text2, fontSize: font.size.xs, fontWeight: "600" },
  scopePillTextActive: { color: colors.accent },
  liveActions: { flexDirection: "row", gap: space.sm, alignItems: "center" },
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

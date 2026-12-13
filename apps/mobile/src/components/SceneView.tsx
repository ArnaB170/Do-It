import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";
import { useIsFocused } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { EMBED_READY, encodeSceneMessage, validateTheme } from "@do-it/scene-core";
import { isThemeId, type ThemeId } from "@do-it/data";
import { themes } from "@do-it/themes";
import { embedTarget, isAllowedUrl } from "@/lib/embed-url";
import { ProgressBar } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

const TARGET = embedTarget(process.env.EXPO_PUBLIC_WEB_URL);
const DEFAULT_THEME: ThemeId = "bonsai";
/** How long to wait for the page's "ready" before showing the offline state. */
const READY_TIMEOUT_MS = 15_000;
/** Clock updates for time-reactive layers. */
const CLOCK_MS = 60_000;
/** Unfocused/backgrounded longer than this: drop the WebView to save battery (it reloads on return). */
const SLEEP_AFTER_MS = 10_000;

export interface SceneStep { id: string; label: string; done: boolean; weight?: number }

interface Props {
  themeId: string;
  steps: SceneStep[];
  deadline: { start: string; end: string };
  title?: string;
  /** 0–1, shown in the offline fallback. */
  progress: number;
}

type Status = "loading" | "ready" | "error" | "unconfigured";

/**
 * The website's animated scene (apps/web /embed) inside a locked-down WebView.
 * Only scene data is sent: theme id, step ids/labels/done, deadline, title and the clock.
 * No auth token, user id or cookies ever reach the page.
 */
export function SceneView({ themeId, steps, deadline, title, progress }: Props) {
  const theme: ThemeId = isThemeId(themeId) ? themeId : DEFAULT_THEME;
  const { aspect, background } = useMemo(() => {
    const meta = validateTheme(themes[theme]).config.meta;
    const bg = meta.background;
    return { aspect: meta.viewBox[0] / meta.viewBox[1], background: /^#[0-9a-f]{3,8}$/i.test(bg) ? bg : colors.surface };
  }, [theme]);

  // WebView<{}>: the default generic (undefined) collapses its props type to never in TS 6.
  const ref = useRef<WebView<{}>>(null);
  const [status, setStatus] = useState<Status>(TARGET ? "loading" : "unconfigured");
  const [attempt, setAttempt] = useState(0);
  const awake = useAwake();
  const readyRef = useRef(false);

  // The scene data (without the clock); re-sent whenever it changes so the scene animates in place.
  const sceneKey = useMemo(() => JSON.stringify({ theme, steps, deadline, title }), [theme, steps, deadline, title]);
  const send = useCallback(() => {
    if (!readyRef.current || !ref.current) return;
    ref.current.postMessage(encodeSceneMessage({ themeId: theme, steps, deadline, title, now: Date.now() }));
  }, [theme, steps, deadline, title]);

  useEffect(() => { send(); }, [sceneKey, send]);

  // Periodic clock so time-reactive layers (light, sky) keep moving.
  useEffect(() => {
    if (status !== "ready" || !awake) return;
    const id = setInterval(send, CLOCK_MS);
    return () => clearInterval(id);
  }, [status, awake, send]);

  // No "ready" in time: show the offline fallback.
  useEffect(() => {
    if (status !== "loading" || !awake) return;
    const id = setTimeout(() => setStatus((s) => (s === "loading" ? "error" : s)), READY_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [status, awake, attempt]);

  // When the WebView is dropped (asleep), it starts fresh on wake.
  useEffect(() => {
    if (!awake) { readyRef.current = false; setStatus((s) => (s === "unconfigured" || s === "error" ? s : "loading")); }
  }, [awake]);

  const retry = () => { readyRef.current = false; setStatus(TARGET ? "loading" : "unconfigured"); setAttempt((n) => n + 1); };

  const onMessage = (e: WebViewMessageEvent) => {
    if (!TARGET || !isAllowedUrl(e.nativeEvent.url, TARGET.origin)) return;
    if (e.nativeEvent.data === EMBED_READY) {
      readyRef.current = true;
      setStatus("ready");
      send();
    }
  };

  const onShouldStart = (req: ShouldStartLoadRequest) => !!TARGET && isAllowedUrl(req.url, TARGET.origin);
  const fail = () => { readyRef.current = false; setStatus("error"); };

  const showWeb = !!TARGET && awake && status !== "error";

  return (
    <View style={[styles.frame, { aspectRatio: aspect, backgroundColor: background }]}>
      {showWeb && (
        <WebView
          key={attempt}
          ref={ref}
          source={{ uri: TARGET.embedUrl }}
          style={[styles.web, { opacity: status === "ready" ? 1 : 0 }]}
          containerStyle={styles.web}
          // Navigation: this origin only. react-native-webview opens URLs that fail originWhitelist in the
          // phone's browser (Linking.openURL), and its match is a prefix test (so "…vercel.app.evil.com"
          // would pass). So the whitelist lets every request reach onShouldStart, and onShouldStart does the
          // exact origin check and blocks everything else outright: nothing is opened anywhere.
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={onShouldStart}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          // No files, no mixed content, no shared or third-party cookies, nothing persisted.
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          incognito
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          // Behaves like a picture, not a browser.
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          setBuiltInZoomControls={false}
          allowsLinkPreview={false}
          allowsBackForwardNavigationGestures={false}
          textInteractionEnabled={false}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          allowsInlineMediaPlayback={false}
          mediaPlaybackRequiresUserAction
          onMessage={onMessage}
          onError={fail}
          onHttpError={fail}
          onContentProcessDidTerminate={retry}
          onRenderProcessGone={retry}
          accessibilityLabel="Animated progress scene"
        />
      )}

      {status === "loading" && awake && (
        <View style={styles.overlay} pointerEvents="none">
          <ActivityIndicator color="rgba(255,255,255,0.8)" />
        </View>
      )}

      {(status === "error" || status === "unconfigured") && (
        <View style={styles.fallback}>
          <View style={styles.fallbackHead}>
            <Feather name={status === "error" ? "wifi-off" : "image"} size={16} color={colors.text2} />
            <Text style={styles.fallbackText}>
              {status === "error" ? "The scene couldn't load. Your progress is still saved." : "Scene not set up: add EXPO_PUBLIC_WEB_URL to apps/mobile/.env."}
            </Text>
          </View>
          <ProgressBar value={progress} height={8} />
          {status === "error" && (
            <Pressable onPress={retry} accessibilityRole="button" style={({ pressed }) => [styles.retry, pressed && { transform: [{ scale: 0.97 }] }]}>
              <Feather name="refresh-cw" size={14} color={colors.text} />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

/** False when the screen has been unfocused or the app backgrounded for a while. */
function useAwake(): boolean {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (focused && active) { setAwake(true); return; }
    const id = setTimeout(() => setAwake(false), SLEEP_AFTER_MS);
    return () => clearTimeout(id);
  }, [focused, active]);
  return awake;
}

const styles = StyleSheet.create({
  frame: { width: "100%", borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.border },
  web: { flex: 1, backgroundColor: "transparent" },
  overlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  fallback: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface, padding: space.lg, gap: space.md, justifyContent: "center" },
  fallbackHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  fallbackText: { flex: 1, color: colors.text2, fontSize: font.size.sm },
  retry: { flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: space.sm, minHeight: 40, paddingHorizontal: space.md + 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated },
  retryText: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
});

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, font, radius, space } from "./theme";

export interface ToastAction {
  label: string;
  onPress: () => void;
}

interface ToastApi {
  error: (message: string) => void;
  info: (message: string, action?: ToastAction) => void;
}
const Ctx = createContext<ToastApi | null>(null);

/** One toast at a time, bottom of the screen, auto-hides after 4.5s (5.5s with action), announced to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: "error" | "info"; action?: ToastAction } | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const hide = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => setToast(null));
  }, [anim]);

  const show = useCallback((message: string, kind: "error" | "info", action?: ToastAction) => {
    setToast({ message, kind, action });
    AccessibilityInfo.announceForAccessibility(message);
    Animated.timing(anim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(hide, action ? 5500 : 4500);
  }, [anim, hide]);

  const error = useCallback((m: string) => show(m, "error"), [show]);
  const info = useCallback((m: string, action?: ToastAction) => show(m, "info", action), [show]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const api = useMemo(() => ({ error, info }), [error, info]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {toast !== null && (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.wrap, { bottom: insets.bottom + space.lg, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
        >
          <View style={[styles.toast, toast.kind === "info" && styles.toastInfo]} accessibilityRole="alert">
            <View style={[styles.dot, toast.kind === "info" && { backgroundColor: colors.accent }]} />
            <Text style={styles.text}>{toast.message}</Text>
            {toast.action && (
              <Pressable
                onPress={() => {
                  const fn = toast.action?.onPress;
                  hide();
                  fn?.();
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.actionText}>{toast.action.label}</Text>
              </Pressable>
            )}
            <Pressable onPress={hide} hitSlop={12} accessibilityRole="button" accessibilityLabel="Dismiss">
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToast must be used inside <ToastProvider>.");
  return v;
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.lg, right: space.lg },
  toast: {
    flexDirection: "row", alignItems: "center", gap: space.md,
    backgroundColor: "#2a1d1a", borderColor: "rgba(224,138,120,0.35)", borderWidth: 1,
    borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: space.lg,
    shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  toastInfo: {
    backgroundColor: colors.elevated,
    borderColor: "rgba(217,178,111,0.35)",
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.bad },
  text: { flex: 1, color: colors.text, fontSize: font.size.md },
  actionBtn: { paddingHorizontal: space.sm + 2, paddingVertical: space.xs + 1, borderRadius: radius.sm, backgroundColor: colors.accentSoft },
  actionText: { color: colors.accent, fontSize: font.size.sm, fontWeight: "700" },
  close: { color: colors.text2, fontSize: font.size.md },
});

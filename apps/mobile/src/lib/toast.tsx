import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, font, radius, space } from "./theme";

interface ToastApi { error: (message: string) => void }
const Ctx = createContext<ToastApi | null>(null);

/** One error toast at a time, bottom of the screen, auto-hides after 4.5 s, announced to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const hide = useCallback(() => {
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => setMessage(null));
  }, [anim]);

  const error = useCallback((m: string) => {
    setMessage(m);
    AccessibilityInfo.announceForAccessibility(m);
    Animated.timing(anim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(hide, 4500);
  }, [anim, hide]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const api = useMemo(() => ({ error }), [error]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {message !== null && (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.wrap, { bottom: insets.bottom + space.lg, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
        >
          <View style={styles.toast} accessibilityRole="alert">
            <View style={styles.dot} />
            <Text style={styles.text}>{message}</Text>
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
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.bad },
  text: { flex: 1, color: colors.text, fontSize: font.size.md },
  close: { color: colors.text2, fontSize: font.size.md },
});

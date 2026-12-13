import { forwardRef, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View,
  type PressableProps, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle,
} from "react-native";
import { colors, font, radius, space } from "@/lib/theme";

/* Button ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  label, onPress, variant = "primary", loading, disabled, icon, style, accessibilityHint,
}: {
  label: string; onPress?: () => void; variant?: Variant; loading?: boolean; disabled?: boolean;
  icon?: ReactNode; style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.btn,
        variantStyle[variant],
        pressed && !off && { transform: [{ scale: 0.97 }], opacity: 0.9 },
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? colors.accentInk : colors.text} />
      ) : (
        <View style={styles.btnRow}>
          {icon}
          <Text style={[styles.btnText, { color: variant === "primary" ? colors.accentInk : variant === "danger" ? colors.bad : colors.text }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const variantStyle: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.borderStrong },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: colors.badSoft, borderWidth: 1, borderColor: "rgba(224,138,120,0.3)" },
};

/* Icon button ------------------------------------------------------------- */

export function IconButton({ label, onPress, children, ...rest }: { label: string; onPress?: () => void; children: ReactNode } & Omit<PressableProps, "children">) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.elevated, transform: [{ scale: 0.94 }] }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

/* Text field -------------------------------------------------------------- */

export const Field = forwardRef<TextInputInstance, TextInputProps & { label?: string; error?: string | null; hint?: string; right?: ReactNode }>(
  function Field({ label, error, hint, right, style, onFocus, onBlur, ...rest }, ref) {
    const [focused, setFocused] = useState(false);
    return (
      <View style={{ gap: space.xs + 2 }}>
        {label && <Text style={styles.label}>{label}</Text>}
        <View style={[styles.inputWrap, focused && { borderColor: colors.accent }, !!error && { borderColor: colors.bad }]}>
          <TextInput
            ref={ref}
            placeholderTextColor={colors.text3}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            keyboardAppearance="dark"
            style={[styles.input, style]}
            onFocus={(e) => { setFocused(true); onFocus?.(e); }}
            onBlur={(e) => { setFocused(false); onBlur?.(e); }}
            accessibilityLabel={label ?? rest.placeholder}
            {...rest}
          />
          {right}
        </View>
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    );
  },
);

/* Card -------------------------------------------------------------------- */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/* Progress bar ------------------------------------------------------------ */

/** Animates scaleX only (no width/layout animation). */
export function ProgressBar({ value, height = 6, tint = colors.accent, marker }: { value: number; height?: number; tint?: string; marker?: number }) {
  const v = Math.max(0, Math.min(1, value));
  const anim = useRef(new Animated.Value(v)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    Animated.timing(anim, { toValue: v, duration: 260, useNativeDriver: true }).start();
  }, [v, anim]);
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
    >
      <Animated.View
        style={{
          position: "absolute", left: 0, top: 0, bottom: 0, width: w, backgroundColor: tint, borderRadius: height / 2,
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-w / 2, 0] }) }, { scaleX: anim }],
        }}
      />
      {marker !== undefined && w > 0 && (
        <View style={[styles.marker, { height: height + 6, top: -3, transform: [{ translateX: Math.max(0, Math.min(1, marker)) * w - 1 }] }]} />
      )}
    </View>
  );
}

/* Misc -------------------------------------------------------------------- */

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" }) {
  return (
    <View style={[styles.pill, tone === "accent" && { backgroundColor: colors.accentSoft, borderColor: "rgba(217,178,111,0.3)" }]}>
      <Text style={[styles.pillText, tone === "accent" && { color: colors.accent }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: space.lg + 2, alignItems: "center", justifyContent: "center" },
  btnRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  btnText: { fontSize: font.size.md, fontWeight: "600" },
  iconBtn: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  label: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
  inputWrap: {
    flexDirection: "row", alignItems: "center", minHeight: 50, borderRadius: radius.md,
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md + 2,
  },
  input: { flex: 1, color: colors.text, fontSize: font.size.md + 1, paddingVertical: space.md },
  error: { color: colors.bad, fontSize: font.size.sm },
  hint: { color: colors.text3, fontSize: font.size.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg + 2,
  },
  track: { width: "100%", backgroundColor: "rgba(255,255,255,0.07)", overflow: "visible" },
  marker: { position: "absolute", left: 0, width: 2, borderRadius: 1, backgroundColor: colors.text2 },
  eyebrow: { color: colors.text3, fontSize: font.size.xs, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase" },
  pill: { alignSelf: "flex-start", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.elevated, paddingHorizontal: space.sm + 2, paddingVertical: 3 },
  pillText: { color: colors.text2, fontSize: font.size.xs, fontWeight: "500" },
});

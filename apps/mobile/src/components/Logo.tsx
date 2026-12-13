import { View } from "react-native";
import { colors } from "@/lib/theme";

/** The website's gold tile mark, drawn with plain views. */
export function Logo({ size = 28 }: { size?: number }) {
  const r = size * 0.3;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: r, backgroundColor: "#c99a52", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" }}
    >
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: size * 0.55, backgroundColor: colors.accent, opacity: 0.9 }} />
      <View style={{ position: "absolute", left: size * 0.18, right: size * 0.18, top: size * 0.12, height: size * 0.18, borderRadius: size, backgroundColor: "rgba(255,255,255,0.28)" }} />
    </View>
  );
}

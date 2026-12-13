/** Design tokens, matching apps/web/app/globals.css (dark, gold accent). */
import { Platform } from "react-native";

export const colors = {
  bg: "#0e0f11",
  surface: "#16171a",
  elevated: "#1d1f23",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.14)",
  text: "#f1efe9",
  text2: "#a8a49b",
  text3: "#75726b",
  accent: "#d9b26f",
  accentInk: "#1a1408",
  accentSoft: "rgba(217,178,111,0.14)",
  good: "#8fbf8a",
  warn: "#d9b26f",
  bad: "#e08a78",
  badSoft: "rgba(224,138,120,0.12)",
} as const;

export const toneColor = { good: colors.good, warn: colors.warn, bad: colors.bad } as const;

/** Concentric radii: outer = inner + padding. */
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const font = {
  size: { xs: 12, sm: 13, md: 15, lg: 17, xl: 22, xxl: 30 },
  /** Keeps counters and percentages from jittering as digits change. */
  tabular: { fontVariant: ["tabular-nums"] as ["tabular-nums"] },
  serif: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
} as const;

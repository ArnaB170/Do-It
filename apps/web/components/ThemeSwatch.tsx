import type { ThemeId } from "@do-it/data";
import { THEME_META } from "@/lib/themes-meta";

export function ThemeSwatch({ id, size = 20 }: { id: ThemeId; size?: number }) {
  const [a, b, c] = THEME_META[id]?.colors ?? ["#2e333c", "#d9b26f", "#f1efe9"];
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flex: "none",
        display: "inline-block",
        background: `radial-gradient(circle at 30% 30%, ${c} 0 18%, transparent 19%), linear-gradient(135deg, ${a}, ${b})`,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)",
      }}
    />
  );
}

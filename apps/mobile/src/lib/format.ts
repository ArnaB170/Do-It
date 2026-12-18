/** Presentation helpers only (no progress or time math: that lives in @do-it/scene-core). */
import { toPlainText } from "@do-it/scene-core";
import { THEME_IDS, isThemeId, type BuiltInThemeId, type ThemeId } from "@do-it/data";
import { themes } from "@do-it/themes";
import { getThemeCatalogEntry } from "./theme-catalog-plan";

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const signedPct = (v: number) => {
  const r = Math.round(v * 100);
  return `${r > 0 ? "+" : r < 0 ? "−" : "±"}${Math.abs(r)}%`;
};

/** Theme display info comes from the theme JSON itself (meta.name), as plain text. */
function meta(id: BuiltInThemeId): { name?: unknown } {
  return ((themes[id] as { meta?: unknown }).meta ?? {}) as { name?: unknown };
}

export function themeName(id: string): string {
  const remote = getThemeCatalogEntry(id);
  if (remote?.name) return toPlainText(remote.name);
  if (!isThemeId(id)) return "Unknown scene";
  if (Object.prototype.hasOwnProperty.call(themes, id)) {
    const raw = meta(id as BuiltInThemeId).name;
    if (typeof raw === "string" && raw.trim()) return toPlainText(raw);
  }
  return id;
}

export const THEME_CHOICES: { id: ThemeId; name: string }[] = THEME_IDS.map((id) => ({ id, name: themeName(id) }));

export function formatDeadline(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "No deadline";
  return `${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

/** Splits pasted text into step labels (one per line; strips bullets and numbering). */
export function splitSteps(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

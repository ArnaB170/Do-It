/** Pure remote theme catalog parser & merger (framework-free, unit-tested in Node). */

export const THEME_CATALOG_KEY = "doit_theme_catalog_v1";
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const HEX_RE = /^#[0-9a-f]{3,8}$/i;

export interface ThemeCatalogEntry {
  id: string;
  name: string;
  blurb?: string;
  background: string;
  aspect: number;
  colors?: string[];
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

/** Parses and sanitizes the JSON returned by GET /api/themes. Never throws. */
export function parseRemoteThemeCatalog(raw: unknown): ThemeCatalogEntry[] {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const items = Array.isArray(obj)
    ? obj
    : obj && typeof obj === "object" && Array.isArray((obj as { themes?: unknown }).themes)
      ? (obj as { themes: unknown[] }).themes
      : [];

  const seen = new Set<string>();
  const out: ThemeCatalogEntry[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!SLUG_RE.test(id) || seen.has(id)) continue;
    const name = cleanText(rec.name, 60);
    if (!name) continue;
    const bg = typeof rec.background === "string" && HEX_RE.test(rec.background.trim()) ? rec.background.trim() : "#0e0f11";
    const aspect = typeof rec.aspect === "number" && Number.isFinite(rec.aspect) && rec.aspect > 0.5 && rec.aspect < 4 ? rec.aspect : 1.5;
    const blurb = cleanText(rec.blurb, 240) || undefined;
    const colors = Array.isArray(rec.colors)
      ? rec.colors.filter((c): c is string => typeof c === "string" && HEX_RE.test(c.trim())).slice(0, 3)
      : undefined;
    seen.add(id);
    out.push({ id, name, blurb, background: bg, aspect, ...(colors?.length ? { colors } : {}) });
  }
  return out;
}

/** In-memory registry of remote themes fetched from GET /api/themes (framework-free for Vitest). */
let catalogEntries: ThemeCatalogEntry[] = [];

export function setThemeCatalogEntries(entries: ThemeCatalogEntry[]): void {
  catalogEntries = entries;
}

export function getThemeCatalog(): ThemeCatalogEntry[] {
  return catalogEntries;
}

export function getThemeCatalogEntry(id: string): ThemeCatalogEntry | undefined {
  return catalogEntries.find((e) => e.id === id);
}

/** Merges built-in theme choices with newly discovered remote themes while preserving order. */
export function mergeThemeChoices(
  local: readonly { id: string; name: string }[],
  remote: readonly ThemeCatalogEntry[],
): { id: string; name: string; blurb?: string }[] {
  const byId = new Map<string, { id: string; name: string; blurb?: string }>();
  for (const t of local) byId.set(t.id, { id: t.id, name: t.name });
  for (const r of remote) {
    const existing = byId.get(r.id);
    if (existing) {
      byId.set(r.id, { ...existing, name: r.name, ...(r.blurb ? { blurb: r.blurb } : {}) });
    } else {
      byId.set(r.id, { id: r.id, name: r.name, ...(r.blurb ? { blurb: r.blurb } : {}) });
    }
  }
  return Array.from(byId.values());
}

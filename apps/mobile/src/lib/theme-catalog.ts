import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { registerRemoteThemeIds } from "@do-it/data";
import { embedTarget } from "@/lib/embed-url";
import {
  THEME_CATALOG_KEY,
  getThemeCatalog,
  getThemeCatalogEntry,
  parseRemoteThemeCatalog,
  setThemeCatalogEntries,
  type ThemeCatalogEntry,
} from "@/lib/theme-catalog-plan";

export { getThemeCatalog, getThemeCatalogEntry };

let loaded = false;
let initPromise: Promise<ThemeCatalogEntry[]> | null = null;
let refreshPromise: Promise<ThemeCatalogEntry[]> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

function applyEntries(next: ThemeCatalogEntry[]) {
  setThemeCatalogEntries(next);
  registerRemoteThemeIds(next.map((e) => e.id));
  notify();
}

/** Loads cached remote themes from SecureStore and registers their IDs immediately. */
export async function initThemeCatalog(): Promise<ThemeCatalogEntry[]> {
  if (loaded) return getThemeCatalog();
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const raw = await SecureStore.getItemAsync(THEME_CATALOG_KEY);
      if (raw) {
        const parsed = parseRemoteThemeCatalog(raw);
        if (parsed.length) applyEntries(parsed);
      }
    } catch {
      /* ignore SecureStore errors */
    } finally {
      loaded = true;
    }
    void refreshThemeCatalog();
    return getThemeCatalog();
  })();
  return initPromise;
}

/** Fetches the latest theme catalog from Vercel /api/themes so new web themes appear instantly with no APK reinstall. */
export async function refreshThemeCatalog(): Promise<ThemeCatalogEntry[]> {
  const target = embedTarget(process.env.EXPO_PUBLIC_WEB_URL);
  if (!target) return getThemeCatalog();
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${target.origin}/api/themes`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return getThemeCatalog();
      const json: unknown = await res.json();
      const parsed = parseRemoteThemeCatalog(json);
      if (parsed.length > 0) {
        applyEntries(parsed);
        await SecureStore.setItemAsync(THEME_CATALOG_KEY, JSON.stringify({ themes: parsed })).catch(() => {});
      }
    } catch {
      /* offline or unreachable — keep cached & built-in themes */
    } finally {
      refreshPromise = null;
    }
    return getThemeCatalog();
  })();
  return refreshPromise;
}

export function useThemeCatalog(): ThemeCatalogEntry[] {
  const [entries, setEntries] = useState<ThemeCatalogEntry[]>(getThemeCatalog);
  useEffect(() => {
    const onChange = () => setEntries(getThemeCatalog());
    listeners.add(onChange);
    void initThemeCatalog();
    return () => { listeners.delete(onChange); };
  }, []);
  return entries;
}

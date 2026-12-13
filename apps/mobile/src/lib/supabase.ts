import "react-native-url-polyfill/auto";
import { AppState, type AppStateStatus } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient, processLock } from "@supabase/supabase-js";
import type { Database, DoItClient } from "@do-it/data";
import { createChunkedStorage } from "./chunked-storage";

// Inlined by Expo at build time from apps/mobile/.env (only EXPO_PUBLIC_* vars are exposed).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isConfigured = /^https:\/\/.+/.test(url) && anonKey.length > 20;

/** Session lives in the device keychain/keystore (expo-secure-store), never AsyncStorage. */
const storage = createChunkedStorage({
  getItemAsync: (k) => SecureStore.getItemAsync(k),
  setItemAsync: (k, v) => SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
  deleteItemAsync: (k) => SecureStore.deleteItemAsync(k),
});

export const supabase: DoItClient = createClient<Database>(
  isConfigured ? url : "https://not-configured.invalid",
  isConfigured ? anonKey : "not-configured",
  {
    auth: {
      storage,
      storageKey: "doit-auth",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  },
);

/**
 * Token refresh only while the app is in the foreground: timers don't run reliably in the
 * background, so stop there and refresh immediately when the user comes back.
 */
const onChange = (state: AppStateStatus) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
};
AppState.addEventListener("change", onChange);
if (AppState.currentState === "active") supabase.auth.startAutoRefresh();

"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database, DoItClient } from "@do-it/data";
import { NOT_CONFIGURED, supabaseEnv } from "./env";

let client: DoItClient | null = null;

/** Browser Supabase client (one per tab). Session cookies are shared with the server. */
export function getBrowserClient(): DoItClient {
  if (client) return client;
  const env = supabaseEnv();
  if (!env) throw new Error(NOT_CONFIGURED);
  client = createBrowserClient<Database>(env.url, env.key);
  return client;
}

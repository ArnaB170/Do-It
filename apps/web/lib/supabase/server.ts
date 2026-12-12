import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Database, DoItClient } from "@do-it/data";
import { supabaseEnv } from "./env";

/** Supabase client for Server Components, Route Handlers and Server Actions. Null if not configured. */
export async function getServerClient(): Promise<DoItClient | null> {
  const env = supabaseEnv();
  if (!env) return null;
  const store = await cookies();
  return createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there. Middleware refreshes the session.
        }
      },
    },
  });
}

/** The signed-in user (verified with Supabase Auth), or null. */
export async function getUser() {
  const supabase = await getServerClient();
  if (!supabase) return { supabase: null, user: null };
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

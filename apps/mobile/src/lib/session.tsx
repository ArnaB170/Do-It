import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { cancelAllReminders } from "./notifications";
import { unpinLiveWallpaperTask } from "./live-wallpaper";

interface SessionValue {
  session: Session | null;
  /** True until the stored session has been read from secure storage. */
  isLoading: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (alive) setSession(data.session); })
      .catch(() => { if (alive) setSession(null); })
      .finally(() => { if (alive) setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const value = useMemo<SessionValue>(() => ({
    session,
    isLoading,
    signOut: async () => {
      await cancelAllReminders().catch(() => {});
      await unpinLiveWallpaperTask().catch(() => {});
      const { error } = await supabase.auth.signOut();
      // If the server can't be reached, still clear the local session so the user is signed out here.
      if (error) await supabase.auth.signOut({ scope: "local" });
    },
  }), [session, isLoading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>.");
  return v;
}

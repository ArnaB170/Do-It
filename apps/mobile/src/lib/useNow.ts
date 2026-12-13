import { useEffect, useState } from "react";
import { AppState } from "react-native";

/** Current time, re-read every `intervalMs` and whenever the app returns to the foreground. */
export function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, intervalMs);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") tick(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [intervalMs]);
  return now;
}

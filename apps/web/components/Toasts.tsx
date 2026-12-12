"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import ui from "@/app/ui.module.css";

type Toast = { id: number; message: string };
const Ctx = createContext<(message: string) => void>(() => {});

/** Error toasts. Announced politely to screen readers; dismiss after 6 s or on click. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string) => {
      const id = ++seq.current;
      setToasts((t) => [...t.filter((x) => x.message !== message).slice(-2), { id, message }]);
      setTimeout(() => dismiss(id), 6000);
    },
    [dismiss],
  );
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className={ui.toastWrap} role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={ui.toast}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M8 4.8v3.6M8 10.9v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            <span>{t.message}</span>
            <button className={ui.iconBtn} onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

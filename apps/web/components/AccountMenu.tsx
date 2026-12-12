"use client";
import { useEffect, useRef, useState } from "react";
import ui from "@/app/ui.module.css";
import { IconOut } from "./Icons";

export function AccountMenu({ email, name }: { email: string; name: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const display = name || email.split("@")[0];
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className={ui.account} ref={ref}>
      <button className={ui.avatarBtn} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={ui.avatar} aria-hidden="true">{display.slice(0, 1).toUpperCase()}</span>
        <span>{display}</span>
      </button>
      {open && (
        <div className={ui.menu} role="menu">
          <div className={ui.menuHead}>
            <div className={ui.menuName}>{display}</div>
            <div className={ui.menuEmail}>{email}</div>
          </div>
          <form action="/auth/sign-out" method="post">
            <button className={ui.menuItem} role="menuitem" type="submit"><IconOut /> Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}

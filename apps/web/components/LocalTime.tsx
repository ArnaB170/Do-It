"use client";
import { useEffect, useState } from "react";

const fmt = (d: Date, withYear: boolean) =>
  d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: withYear ? "numeric" : undefined, hour: "2-digit", minute: "2-digit" });

/** Formats in the viewer's time zone. Renders after mount so server and client never disagree. */
export function LocalTime({ iso, relative = false }: { iso: string; relative?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const d = new Date(iso);
  if (!now) return <span style={{ opacity: 0 }}>{" ".repeat(16)}</span>;
  const text = fmt(d, d.getFullYear() !== now.getFullYear());
  return (
    <time dateTime={iso} title={d.toString()}>
      {text}
      {relative && <span style={{ color: "var(--text-3)" }}> · {relativeTo(d, now)}</span>}
    </time>
  );
}

export function relativeTo(d: Date, now: Date): string {
  const ms = d.getTime() - now.getTime();
  const abs = Math.abs(ms);
  const min = 60_000, hour = 60 * min, day = 24 * hour;
  const v = abs < hour ? `${Math.max(1, Math.round(abs / min))} min` : abs < day ? `${Math.round(abs / hour)} h` : `${Math.round(abs / day)} day${Math.round(abs / day) === 1 ? "" : "s"}`;
  return ms >= 0 ? `in ${v}` : `${v} overdue`;
}

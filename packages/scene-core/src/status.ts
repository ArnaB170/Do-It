/** Human-facing status derived from progress/time. Pure; shared by web and mobile UIs. */
import type { Derived } from "./derive";

export type PaceTone = "good" | "warn" | "bad";
export type PaceKind = "complete" | "overdue" | "falling-behind" | "slightly-behind" | "on-track" | "ahead";

export interface PaceStatus {
  kind: PaceKind;
  label: string;
  tone: PaceTone;
}

export type BlockUrgencyKind = "now" | "soon" | "overdue" | "later";

export interface BlockUrgency {
  kind: BlockUrgencyKind;
  label: string;
  tone: PaceTone;
}

const BLOCK_LABELS: Record<BlockUrgencyKind, string> = {
  now: "Now",
  soon: "Soon",
  overdue: "Overdue",
  later: "Later",
};

/**
 * Urgency of a block from its time range alone (pure; web + mobile).
 * - `overdue` — the block's end has passed;
 * - `now` — the block is happening right now (start ≤ now ≤ end);
 * - `soon` — it starts within `windowMs` (default 30 min);
 * - `later` — everything else.
 */
export function blockUrgency(start: Date, end: Date, now: Date, windowMs = 30 * 60_000): BlockUrgency {
  const t = now.getTime();
  const kind: BlockUrgencyKind = t > end.getTime() ? "overdue" : t >= start.getTime() ? "now" : start.getTime() - t <= windowMs ? "soon" : "later";
  const tone: PaceTone = kind === "overdue" ? "bad" : kind === "soon" ? "warn" : "good";
  return { kind, label: BLOCK_LABELS[kind], tone };
}

const LABELS: Record<PaceKind, string> = {
  complete: "Complete",
  overdue: "Past the deadline",
  "falling-behind": "Falling behind",
  "slightly-behind": "Slightly behind",
  "on-track": "On track",
  ahead: "Ahead",
};

/** Same thresholds the web task page uses: < −0.2 behind, < −0.05 slightly behind, > 0.05 ahead. */
export function paceStatus(d: Pick<Derived, "finale" | "timeUsed" | "pace">): PaceStatus {
  const kind: PaceKind = d.finale
    ? "complete"
    : d.timeUsed >= 1
      ? "overdue"
      : d.pace < -0.2
        ? "falling-behind"
        : d.pace < -0.05
          ? "slightly-behind"
          : d.pace > 0.05
            ? "ahead"
            : "on-track";
  const tone: PaceTone = kind === "complete" || kind === "ahead" || kind === "on-track"
    ? "good"
    : kind === "slightly-behind"
      ? "warn"
      : "bad";
  return { kind, label: LABELS[kind], tone };
}

export interface TimeLeft {
  /** Milliseconds until the deadline; negative once it has passed. */
  ms: number;
  overdue: boolean;
  /** Breakdown of |ms|. */
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function timeLeft(end: Date, now: Date): TimeLeft {
  const ms = end.getTime() - now.getTime();
  let rest = Math.floor(Math.abs(ms) / 1000);
  const days = Math.floor(rest / 86400); rest -= days * 86400;
  const hours = Math.floor(rest / 3600); rest -= hours * 3600;
  const minutes = Math.floor(rest / 60);
  const seconds = rest - minutes * 60;
  return { ms, overdue: ms < 0, days, hours, minutes, seconds };
}

/** Compact countdown, e.g. "2d 4h", "3h 12m", "12m 05s", with " overdue" once past. */
export function formatTimeLeft(t: TimeLeft): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const body = t.days > 0
    ? `${t.days}d ${t.hours}h`
    : t.hours > 0
      ? `${t.hours}h ${pad(t.minutes)}m`
      : `${t.minutes}m ${pad(t.seconds)}s`;
  return t.overdue ? `${body} overdue` : body;
}

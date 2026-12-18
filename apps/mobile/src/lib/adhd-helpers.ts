/** Pure ADHD-friendly task/step helpers (framework-free, unit-tested in Node). */

export interface ReschedulePreset {
  key: "tonight" | "tomorrow" | "3d" | "week";
  label: string;
  date: Date;
}

function futureAt(now: Date, daysAhead: number, hour: number): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Calm rollover presets: omits Tonight if 21:00 is less than 30 minutes away. */
export function reschedulePresets(now: Date): ReschedulePreset[] {
  const out: ReschedulePreset[] = [];
  const tonight = futureAt(now, 0, 21);
  if (tonight.getTime() - now.getTime() > 30 * 60_000) {
    out.push({ key: "tonight", label: "Tonight", date: tonight });
  }
  out.push(
    { key: "tomorrow", label: "Tomorrow", date: futureAt(now, 1, 18) },
    { key: "3d", label: "In 3 days", date: futureAt(now, 3, 18) },
    { key: "week", label: "Next week", date: futureAt(now, 7, 18) },
  );
  return out;
}

/** Splits open tasks into a small Focus stack (max `limit`, pinned live task first) and a collapsible Later list. */
export function splitShortStack<T extends { id: string }>(
  openTasks: T[],
  pinnedId: string | null,
  limit = 3,
): { focus: T[]; later: T[] } {
  if (openTasks.length <= limit) return { focus: openTasks, later: [] };
  const ordered =
    pinnedId && openTasks.some((t) => t.id === pinnedId)
      ? [...openTasks.filter((t) => t.id === pinnedId), ...openTasks.filter((t) => t.id !== pinnedId)]
      : openTasks;
  return {
    focus: ordered.slice(0, Math.max(0, limit)),
    later: ordered.slice(Math.max(0, limit)),
  };
}

export interface PickableTask {
  id: string;
  title: string;
  deadlineEnd: string;
  doneCount: number;
  stepCount: number;
  progress: number;
}

/** Picks one low-friction task when decision fatigue hits, with a brief reason why. */
export function pickTaskForMe<T extends PickableTask>(
  openTasks: T[],
  now: Date,
  excludeId?: string | null,
): { task: T; reason: string } | null {
  if (openTasks.length === 0) return null;
  const pool =
    excludeId && openTasks.length > 1
      ? openTasks.filter((t) => t.id !== excludeId)
      : openTasks;
  if (pool.length === 0) return null;

  const remaining = (t: T) => {
    const rem = t.stepCount - t.doneCount;
    return rem > 0 ? rem : Number.MAX_SAFE_INTEGER;
  };
  const endMs = (t: T) => {
    const ms = new Date(t.deadlineEnd).getTime();
    return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
  };

  const sorted = [...pool].sort((a, b) => {
    const ra = remaining(a);
    const rb = remaining(b);
    if (ra !== rb) return ra - rb;
    if (a.progress !== b.progress) return b.progress - a.progress;
    return endMs(a) - endMs(b);
  });

  const chosen = sorted[0];
  const rem = chosen.stepCount - chosen.doneCount;
  const pct = Math.round(chosen.progress * 100);
  const soonestId = [...pool].sort((a, b) => endMs(a) - endMs(b))[0]?.id;
  const msLeft = endMs(chosen) - now.getTime();

  let reason: string;
  if (rem === 1) reason = "Only 1 step left";
  else if (pct >= 50) reason = `Already ${pct}% done`;
  else if (chosen.id === soonestId && msLeft <= 48 * 3_600_000) reason = "Due soonest";
  else if (rem > 0 && rem <= 3) reason = `Quick win · ${rem} steps left`;
  else reason = "Good next place to start";

  return { task: chosen, reason };
}

/** Counts tasks completed on `now`'s local calendar day. */
export function countCompletedToday(tasks: { completedAt: string | null }[], now: Date): number {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  let count = 0;
  for (const t of tasks) {
    if (!t.completedAt) continue;
    const dt = new Date(t.completedAt);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      count++;
    }
  }
  return count;
}

/** Returns the first unchecked step ("Now"), the second ("Up next"), and total unchecked count. */
export function nextStepsPreview<T extends { done: boolean }>(
  steps: T[],
): { current: T | null; next: T | null; remainingCount: number } {
  const open = steps.filter((s) => !s.done);
  return {
    current: open[0] ?? null,
    next: open[1] ?? null,
    remainingCount: open.length,
  };
}

/** Pure reminder planning and reconciliation logic (framework-free, unit-tested in Node). */

export type ReminderOffsetKey = "24h" | "3h" | "1h" | "0m";
export type NotificationTone = "direct" | "gentle";

export const REMINDER_OFFSETS: readonly { key: ReminderOffsetKey; label: string; msBefore: number }[] = [
  { key: "24h", label: "1 day before", msBefore: 86_400_000 },
  { key: "3h", label: "3 hours before", msBefore: 10_800_000 },
  { key: "1h", label: "1 hour before", msBefore: 3_600_000 },
  { key: "0m", label: "At deadline", msBefore: 0 },
];

export const REMINDER_CATEGORY_ID = "deadline_reminder";
export const ACTION_SNOOZE_15M = "snooze_15m";
export const ACTION_MOVE_TOMORROW = "move_tomorrow";

export interface NotificationPrefs {
  enabled: boolean;
  promptDismissed: boolean;
  offsets: ReminderOffsetKey[];
  tone: NotificationTone;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  promptDismissed: false,
  offsets: ["24h", "3h", "1h", "0m"],
  tone: "direct",
};

export const MAX_SCHEDULED_REMINDERS = 60;
export const MIN_LEAD_MS = 10_000;
const ID_PREFIX = "doit-rem:";
const VALID_OFFSET_KEYS = new Set<ReminderOffsetKey>(REMINDER_OFFSETS.map((o) => o.key));

export function parseNotificationPrefs(raw: string | null): NotificationPrefs {
  if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS, offsets: [...DEFAULT_NOTIFICATION_PREFS.offsets] };
  try {
    const json = JSON.parse(raw) as Partial<NotificationPrefs> | null;
    if (!json || typeof json !== "object") {
      return { ...DEFAULT_NOTIFICATION_PREFS, offsets: [...DEFAULT_NOTIFICATION_PREFS.offsets] };
    }
    const offsets = Array.isArray(json.offsets)
      ? REMINDER_OFFSETS.map((o) => o.key).filter((k) => json.offsets!.includes(k) && VALID_OFFSET_KEYS.has(k))
      : [...DEFAULT_NOTIFICATION_PREFS.offsets];
    const tone: NotificationTone = json.tone === "gentle" ? "gentle" : "direct";
    return {
      enabled: json.enabled === true,
      promptDismissed: json.promptDismissed === true,
      offsets,
      tone,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS, offsets: [...DEFAULT_NOTIFICATION_PREFS.offsets] };
  }
}

export function serializeNotificationPrefs(prefs: NotificationPrefs): string {
  const orderedOffsets = REMINDER_OFFSETS.map((o) => o.key).filter((k) => prefs.offsets.includes(k));
  return JSON.stringify({
    enabled: !!prefs.enabled,
    promptDismissed: !!prefs.promptDismissed,
    offsets: orderedOffsets,
    tone: prefs.tone === "gentle" ? "gentle" : "direct",
  });
}

export function reminderId(taskId: string, offset: ReminderOffsetKey): string {
  return `${ID_PREFIX}${taskId}:${offset}`;
}

export function isDoItReminderId(id: string): boolean {
  return id.startsWith(ID_PREFIX);
}

export function isDoItTaskReminderId(id: string, taskId: string): boolean {
  return id.startsWith(`${ID_PREFIX}${taskId}:`);
}

export interface ReminderTask {
  id: string;
  title: string;
  deadlineEnd: string;
  completed: boolean;
  doneCount: number;
  stepCount: number;
}

export interface PlannedReminder {
  id: string;
  taskId: string;
  taskTitle: string;
  offset: ReminderOffsetKey;
  fireAtMs: number;
  title: string;
  body: string;
}

function progressSummary(task: ReminderTask): string {
  if (task.stepCount <= 0) return "No steps added yet.";
  const left = Math.max(0, task.stepCount - task.doneCount);
  const pct = Math.round((task.doneCount / task.stepCount) * 100);
  return left === 0
    ? `All ${task.stepCount} steps checked off.`
    : `${left} ${left === 1 ? "step" : "steps"} left · ${pct}% done`;
}

function copyFor(task: ReminderTask, offset: ReminderOffsetKey, tone: NotificationTone): { title: string; body: string } {
  const name = task.title.trim() || "Untitled task";
  const summary = progressSummary(task);
  if (tone === "gentle") {
    switch (offset) {
      case "24h":
        return {
          title: `Whenever you have 5 minutes: ${name}`,
          body: `Tomorrow's date is coming up (${summary}). Starting one tiny step is an option.`,
        };
      case "3h":
        return {
          title: `Gentle check-in on ${name}`,
          body: `No rush — ${summary}. Open for a 5-minute sprint whenever you're ready.`,
        };
      case "1h":
        return {
          title: `Even 5 minutes on ${name} counts`,
          body: `${summary}. You can also move the date anytime.`,
        };
      case "0m":
        return {
          title: `${name} reached its target time`,
          body: `Finish up if you're ready, or move the date whenever you like.`,
        };
    }
  }
  switch (offset) {
    case "24h":
      return { title: `${name} is due tomorrow`, body: summary };
    case "3h":
      return { title: `${name} is due in 3 hours`, body: summary };
    case "1h":
      return { title: `${name} is due in 1 hour`, body: summary };
    case "0m":
      return { title: `${name} is due now`, body: summary };
  }
}

export function snoozeCopy(taskTitle: string, tone: NotificationTone): { title: string; body: string } {
  const name = taskTitle.trim() || "Untitled task";
  return tone === "gentle"
    ? {
        title: `Back whenever you're ready: ${name}`,
        body: "Your 15-minute snooze is up — no pressure to do everything at once.",
      }
    : {
        title: `Reminder: ${name}`,
        body: "Snoozed for 15 minutes.",
      };
}

export function planTaskReminders(task: ReminderTask, prefs: NotificationPrefs, now: Date): PlannedReminder[] {
  if (!prefs.enabled || task.completed || prefs.offsets.length === 0) return [];
  const endMs = new Date(task.deadlineEnd).getTime();
  if (!Number.isFinite(endMs)) return [];
  const minFireMs = now.getTime() + MIN_LEAD_MS;
  const taskTitle = task.title.trim() || "Untitled task";
  const out: PlannedReminder[] = [];
  for (const def of REMINDER_OFFSETS) {
    if (!prefs.offsets.includes(def.key)) continue;
    const fireAtMs = endMs - def.msBefore;
    if (fireAtMs <= minFireMs) continue;
    const { title, body } = copyFor(task, def.key, prefs.tone);
    out.push({
      id: reminderId(task.id, def.key),
      taskId: task.id,
      taskTitle,
      offset: def.key,
      fireAtMs,
      title,
      body,
    });
  }
  return out;
}

export function planAllReminders(
  tasks: ReminderTask[],
  prefs: NotificationPrefs,
  now: Date,
  maxTotal = MAX_SCHEDULED_REMINDERS,
): PlannedReminder[] {
  if (!prefs.enabled || maxTotal <= 0) return [];
  const all = tasks.flatMap((t) => planTaskReminders(t, prefs, now));
  all.sort((a, b) => (a.fireAtMs !== b.fireAtMs ? a.fireAtMs - b.fireAtMs : a.id.localeCompare(b.id)));
  return all.slice(0, maxTotal);
}

export interface ExistingScheduledReminder {
  id: string;
  fireAtMs?: number | null;
  title?: string | null;
  body?: string | null;
}

export function reconcileReminders(
  existing: ExistingScheduledReminder[],
  planned: PlannedReminder[],
): { cancelIds: string[]; schedule: PlannedReminder[] } {
  const byId = new Map<string, PlannedReminder>();
  for (const p of planned) byId.set(p.id, p);

  const cancelIds: string[] = [];
  const keepIds = new Set<string>();

  for (const item of existing) {
    if (!isDoItReminderId(item.id)) continue;
    const target = byId.get(item.id);
    if (!target) {
      cancelIds.push(item.id);
      continue;
    }
    const sameTime = typeof item.fireAtMs === "number" && Math.abs(item.fireAtMs - target.fireAtMs) <= 1000;
    const sameCopy = item.title === target.title && item.body === target.body;
    if (sameTime && sameCopy) {
      keepIds.add(item.id);
    } else {
      cancelIds.push(item.id);
    }
  }

  const schedule = planned.filter((p) => !keepIds.has(p.id));
  return { cancelIds, schedule };
}

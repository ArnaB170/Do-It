import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFS,
  MAX_SCHEDULED_REMINDERS,
  REMINDER_CATEGORY_ID,
  parseNotificationPrefs,
  planAllReminders,
  planTaskReminders,
  reconcileReminders,
  reminderId,
  serializeNotificationPrefs,
  snoozeCopy,
  type NotificationPrefs,
  type ReminderTask,
} from "../src/lib/notifications-plan";

const now = new Date("2026-12-14T00:00:00Z");

const enabledPrefs: NotificationPrefs = {
  enabled: true,
  promptDismissed: true,
  offsets: ["24h", "3h", "1h", "0m"],
  tone: "direct",
};

const openTask: ReminderTask = {
  id: "t1",
  title: "Launch portfolio",
  deadlineEnd: "2026-12-16T00:00:00Z", // 48h after `now`
  completed: false,
  doneCount: 1,
  stepCount: 4,
};

describe("notification preferences", () => {
  it("defaults to opt-out and round-trips serialized prefs", () => {
    expect(parseNotificationPrefs(null)).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(parseNotificationPrefs("bad-json")).toEqual(DEFAULT_NOTIFICATION_PREFS);
    const custom: NotificationPrefs = { enabled: true, promptDismissed: true, offsets: ["1h", "0m"], tone: "gentle" };
    expect(parseNotificationPrefs(serializeNotificationPrefs(custom))).toEqual(custom);
    expect(REMINDER_CATEGORY_ID).not.toMatch(/[:\-]/);
  });

  it("supports low-demand gentle notification copy and snooze copy", () => {
    const gentle = planTaskReminders(openTask, { ...enabledPrefs, tone: "gentle" }, now);
    expect(gentle[0].title).toMatch(/Whenever you have 5 minutes/);
    expect(gentle[0].body).toMatch(/option/);
    expect(snoozeCopy("Launch portfolio", "gentle").body).toMatch(/no pressure/);
  });
});

describe("reminder planning", () => {
  it("returns no reminders when disabled or task is completed", () => {
    expect(planTaskReminders(openTask, DEFAULT_NOTIFICATION_PREFS, now)).toEqual([]);
    expect(planTaskReminders({ ...openTask, completed: true }, enabledPrefs, now)).toEqual([]);
  });

  it("plans enabled offsets that are still in the future and filters past ones", () => {
    const all = planTaskReminders(openTask, enabledPrefs, now);
    expect(all.map((r) => r.offset)).toEqual(["24h", "3h", "1h", "0m"]);
    expect(all[0]).toMatchObject({
      id: reminderId("t1", "24h"),
      fireAtMs: Date.parse("2026-12-15T00:00:00Z"),
      title: "Launch portfolio is due tomorrow",
      body: "3 steps left · 25% done",
    });

    const nearDue: ReminderTask = {
      ...openTask,
      deadlineEnd: "2026-12-14T02:00:00Z", // 2h after `now` -> 24h and 3h already passed
    };
    expect(planTaskReminders(nearDue, enabledPrefs, now).map((r) => r.offset)).toEqual(["1h", "0m"]);
  });

  it("sorts chronologically across tasks and caps at MAX_SCHEDULED_REMINDERS", () => {
    const tasks: ReminderTask[] = Array.from({ length: 20 }, (_, i) => ({
      id: `task-${String(i).padStart(2, "0")}`,
      title: `Task ${i}`,
      deadlineEnd: new Date(now.getTime() + (48 + i) * 3_600_000).toISOString(),
      completed: false,
      doneCount: 0,
      stepCount: 2,
    }));
    const planned = planAllReminders(tasks, enabledPrefs, now);
    expect(planned).toHaveLength(MAX_SCHEDULED_REMINDERS);
    for (let i = 1; i < planned.length; i++) {
      expect(planned[i].fireAtMs).toBeGreaterThanOrEqual(planned[i - 1].fireAtMs);
    }
  });
});

describe("reminder reconciliation", () => {
  it("ignores non-Do-It ids, keeps unchanged reminders, cancels stale, schedules missing", () => {
    const planned = planTaskReminders(openTask, enabledPrefs, now);
    const first = planned[0];
    const second = planned[1];

    const res = reconcileReminders(
      [
        { id: "unrelated-notif", fireAtMs: first.fireAtMs, title: "Other", body: "Other" },
        { id: first.id, fireAtMs: first.fireAtMs, title: first.title, body: first.body },
        { id: second.id, fireAtMs: second.fireAtMs + 60_000, title: second.title, body: second.body },
        { id: reminderId("deleted-task", "1h"), fireAtMs: now.getTime() + 99_999, title: "Old", body: "Old" },
      ],
      planned,
    );

    expect(res.cancelIds).toEqual([second.id, reminderId("deleted-task", "1h")]);
    expect(res.schedule.map((r) => r.id)).toEqual([second.id, planned[2].id, planned[3].id]);
  });
});

import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import {
  ACTION_MOVE_TOMORROW,
  ACTION_SNOOZE_15M,
  DEFAULT_NOTIFICATION_PREFS,
  REMINDER_CATEGORY_ID,
  isDoItReminderId,
  isDoItTaskReminderId,
  parseNotificationPrefs,
  planAllReminders,
  planTaskReminders,
  reconcileReminders,
  serializeNotificationPrefs,
  snoozeCopy,
  type ExistingScheduledReminder,
  type NotificationPrefs,
  type NotificationTone,
  type PlannedReminder,
  type ReminderOffsetKey,
  type ReminderTask,
} from "./notifications-plan";

const PREFS_KEY = "doit_notification_prefs";
export const REMINDER_CHANNEL_ID = "deadline-reminders";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let cachedPrefs: NotificationPrefs = {
  ...DEFAULT_NOTIFICATION_PREFS,
  offsets: [...DEFAULT_NOTIFICATION_PREFS.offsets],
};
let prefsLoaded = false;
let initPromise: Promise<void> | null = null;
let syncQueue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function useNotificationPrefs(): { prefs: NotificationPrefs; loaded: boolean } {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    () => stateSnapshot,
    () => stateSnapshot,
  );
  return snap;
}

let stateSnapshot: { prefs: NotificationPrefs; loaded: boolean } = { prefs: cachedPrefs, loaded: prefsLoaded };
function updateSnapshot(nextPrefs: NotificationPrefs, loaded: boolean) {
  cachedPrefs = nextPrefs;
  prefsLoaded = loaded;
  stateSnapshot = { prefs: cachedPrefs, loaded: prefsLoaded };
  emit();
}

async function savePrefs(next: NotificationPrefs): Promise<void> {
  updateSnapshot(next, true);
  try {
    await SecureStore.setItemAsync(PREFS_KEY, serializeNotificationPrefs(next));
  } catch {
    /* keep in-memory state even if secure store is unavailable */
  }
}

async function loadPrefs(): Promise<NotificationPrefs> {
  if (prefsLoaded) return cachedPrefs;
  try {
    const raw = await SecureStore.getItemAsync(PREFS_KEY);
    const parsed = parseNotificationPrefs(raw);
    updateSnapshot(parsed, true);
    return parsed;
  } catch {
    updateSnapshot(cachedPrefs, true);
    return cachedPrefs;
  }
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: "Deadline reminders",
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: "#d9b26f",
      vibrationPattern: [0, 200, 120, 200],
      sound: "default",
    });
  } catch {
    /* ignore channel creation errors on unsupported platforms */
  }
}

async function ensureCategory(): Promise<void> {
  try {
    await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
      {
        identifier: ACTION_SNOOZE_15M,
        buttonTitle: "Snooze 15m",
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_MOVE_TOMORROW,
        buttonTitle: "Move to tomorrow",
        options: { opensAppToForeground: true },
      },
    ]);
  } catch {
    /* ignore category setup errors on unsupported environments */
  }
}

async function hasOsPermission(): Promise<boolean> {
  try {
    const res = await Notifications.getPermissionsAsync();
    return res.granted;
  } catch {
    return false;
  }
}

function triggerTimestampMs(trigger: Notifications.NotificationTrigger): number | null {
  if (!trigger || typeof trigger !== "object") return null;
  const t = trigger as { type?: unknown; timestamp?: unknown; value?: unknown };
  if (typeof t.timestamp === "number") return t.timestamp;
  if (typeof t.value === "number") return t.value;
  return null;
}

function toExisting(req: Notifications.NotificationRequest): ExistingScheduledReminder {
  return {
    id: req.identifier,
    fireAtMs: triggerTimestampMs(req.trigger),
    title: req.content.title,
    body: req.content.body,
  };
}

async function schedulePlanned(items: PlannedReminder[]): Promise<void> {
  for (const item of items) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: {
        title: item.title,
        body: item.body,
        data: { taskId: item.taskId, taskTitle: item.taskTitle },
        categoryIdentifier: REMINDER_CATEGORY_ID,
        sound: "default",
        color: "#d9b26f",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(item.fireAtMs),
        channelId: REMINDER_CHANNEL_ID,
      },
    });
  }
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = syncQueue.then(fn, fn);
  syncQueue = next.then(() => undefined, () => undefined);
  return next;
}

export function initNotifications(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await ensureChannel();
      await ensureCategory();
      await loadPrefs();
    })();
  }
  return initPromise;
}

export async function requestConsentAndEnable(
  tasks: ReminderTask[],
): Promise<{ ok: true } | { ok: false; canAskAgain: boolean }> {
  await initNotifications();
  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  let canAskAgain = current.canAskAgain;
  if (!granted) {
    const requested = await Notifications.requestPermissionsAsync();
    granted = requested.granted;
    canAskAgain = requested.canAskAgain;
  }
  if (!granted) {
    await savePrefs({ ...cachedPrefs, enabled: false, promptDismissed: true });
    return { ok: false, canAskAgain };
  }
  await ensureChannel();
  await savePrefs({ ...cachedPrefs, enabled: true, promptDismissed: true });
  await syncAllTaskReminders(tasks);
  return { ok: true };
}

export async function disableNotifications(): Promise<void> {
  await initNotifications();
  await savePrefs({ ...cachedPrefs, enabled: false });
  await cancelAllReminders();
}

export async function dismissNotificationPrompt(): Promise<void> {
  await initNotifications();
  await savePrefs({ ...cachedPrefs, promptDismissed: true });
}

export async function setReminderOffsets(offsets: ReminderOffsetKey[], tasks: ReminderTask[]): Promise<void> {
  await initNotifications();
  await savePrefs({ ...cachedPrefs, offsets });
  await syncAllTaskReminders(tasks);
}

export async function setNotificationTone(tone: NotificationTone, tasks: ReminderTask[]): Promise<void> {
  await initNotifications();
  await savePrefs({ ...cachedPrefs, tone });
  await syncAllTaskReminders(tasks);
}

export async function snoozeReminderAsync(taskId: string, taskTitle: string, minutes = 15): Promise<void> {
  await initNotifications();
  if (!(await hasOsPermission())) return;
  await ensureChannel();
  await ensureCategory();
  const copy = snoozeCopy(taskTitle, cachedPrefs.tone);
  await Notifications.scheduleNotificationAsync({
    identifier: `doit-rem:${taskId}:snooze`,
    content: {
      title: copy.title,
      body: copy.body,
      data: { taskId, taskTitle },
      categoryIdentifier: REMINDER_CATEGORY_ID,
      sound: "default",
      color: "#d9b26f",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + minutes * 60_000),
      channelId: REMINDER_CHANNEL_ID,
    },
  });
}

export function syncAllTaskReminders(tasks: ReminderTask[]): Promise<void> {
  return enqueue(async () => {
    await initNotifications();
    if (!cachedPrefs.enabled || !(await hasOsPermission())) {
      const existing = await Notifications.getAllScheduledNotificationsAsync();
      for (const req of existing) {
        if (isDoItReminderId(req.identifier)) {
          await Notifications.cancelScheduledNotificationAsync(req.identifier);
        }
      }
      return;
    }
    await ensureChannel();
    const planned = planAllReminders(tasks, cachedPrefs, new Date());
    const existing = (await Notifications.getAllScheduledNotificationsAsync()).map(toExisting);
    const { cancelIds, schedule } = reconcileReminders(existing, planned);
    for (const id of cancelIds) {
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    await schedulePlanned(schedule);
  });
}

export function syncSingleTaskReminders(task: ReminderTask): Promise<void> {
  return enqueue(async () => {
    await initNotifications();
    const existingAll = await Notifications.getAllScheduledNotificationsAsync();
    const existingForTask = existingAll.filter((r) => isDoItTaskReminderId(r.identifier, task.id)).map(toExisting);
    if (!cachedPrefs.enabled || !(await hasOsPermission())) {
      for (const item of existingForTask) {
        await Notifications.cancelScheduledNotificationAsync(item.id);
      }
      return;
    }
    await ensureChannel();
    const planned = planTaskReminders(task, cachedPrefs, new Date());
    const { cancelIds, schedule } = reconcileReminders(existingForTask, planned);
    for (const id of cancelIds) {
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    await schedulePlanned(schedule);
  });
}

export function cancelTaskReminders(taskId: string): Promise<void> {
  return enqueue(async () => {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of existing) {
      if (isDoItTaskReminderId(req.identifier, taskId)) {
        await Notifications.cancelScheduledNotificationAsync(req.identifier);
      }
    }
  });
}

export function cancelAllReminders(): Promise<void> {
  return enqueue(async () => {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of existing) {
      if (isDoItReminderId(req.identifier)) {
        await Notifications.cancelScheduledNotificationAsync(req.identifier);
      }
    }
  });
}

export async function sendTestNotificationAsync(): Promise<void> {
  await initNotifications();
  const perm = await Notifications.getPermissionsAsync();
  const granted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) {
    throw new Error("Allow notifications in settings to send a test reminder.");
  }
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Do-It reminders are on",
      body: "You'll get notified before your task deadlines.",
      sound: "default",
      color: "#d9b26f",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + 2000),
      channelId: REMINDER_CHANNEL_ID,
    },
  });
}

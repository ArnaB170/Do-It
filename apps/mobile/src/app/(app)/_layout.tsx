import { useEffect, useRef } from "react";
import { router, Stack } from "expo-router";
import * as Notifications from "expo-notifications";
import { updateTask } from "@do-it/data";
import { supabase } from "@/lib/supabase";
import { initNotifications, snoozeReminderAsync, syncSingleTaskReminders } from "@/lib/notifications";
import { ACTION_MOVE_TOMORROW, ACTION_SNOOZE_15M } from "@/lib/notifications-plan";
import { initFocusPrefs } from "@/lib/preferences";
import { initThemeCatalog } from "@/lib/theme-catalog";
import { colors } from "@/lib/theme";

export default function AppLayout() {
  const handledAction = useRef<string | null>(null);

  useEffect(() => {
    void initNotifications();
    void initFocusPrefs();
    void initThemeCatalog();

    const handleResponse = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      const action = response.actionIdentifier;
      const key = `${id}:${action}`;
      if (handledAction.current === key) return;
      handledAction.current = key;

      const data = response.notification.request.content.data as { taskId?: unknown; taskTitle?: unknown } | undefined;
      const taskId = typeof data?.taskId === "string" && data.taskId.trim() ? data.taskId : null;
      const taskTitle = typeof data?.taskTitle === "string" ? data.taskTitle : (response.notification.request.content.title ?? "Untitled task");
      if (!taskId) return;

      if (action === ACTION_SNOOZE_15M) {
        await snoozeReminderAsync(taskId, taskTitle, 15).catch(() => {});
        await Notifications.dismissNotificationAsync(id).catch(() => {});
        return;
      }

      if (action === ACTION_MOVE_TOMORROW) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(18, 0, 0, 0);
        try {
          const updated = await updateTask(supabase, taskId, { deadlineEnd: tomorrow });
          await syncSingleTaskReminders({
            id: updated.id,
            title: updated.title,
            deadlineEnd: updated.deadlineEnd,
            completed: !!updated.completedAt,
            doneCount: 0,
            stepCount: 0,
          }).catch(() => {});
        } catch {
          /* still navigate to the task if offline */
        }
        await Notifications.dismissNotificationAsync(id).catch(() => {});
        router.push({ pathname: "/task/[id]", params: { id: taskId } });
        return;
      }

      router.push({ pathname: "/task/[id]", params: { id: taskId } });
    };

    Notifications.getLastNotificationResponseAsync()
      .then((res) => { void handleResponse(res); })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((res) => { void handleResponse(res); });
    return () => sub.remove();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.text, fontWeight: "600" },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="new" options={{ title: "New task", presentation: "modal" }} />
      <Stack.Screen name="week" options={{ title: "This week" }} />
      <Stack.Screen name="task/[id]" options={{ title: "" }} />
    </Stack>
  );
}

import { useEffect, useRef } from "react";
import { router, Stack } from "expo-router";
import * as Notifications from "expo-notifications";
import { initNotifications } from "@/lib/notifications";
import { colors } from "@/lib/theme";

export default function AppLayout() {
  const handledResponseId = useRef<string | null>(null);

  useEffect(() => {
    void initNotifications();

    const openFromResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handledResponseId.current === id) return;
      const taskId = response.notification.request.content.data?.taskId;
      if (typeof taskId === "string" && taskId.trim()) {
        handledResponseId.current = id;
        router.push({ pathname: "/task/[id]", params: { id: taskId } });
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then(openFromResponse)
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(openFromResponse);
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
      <Stack.Screen name="task/[id]" options={{ title: "" }} />
    </Stack>
  );
}

import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, router, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { getTasks, type TaskSummary } from "@do-it/data";
import { formatTimeLeft, timeLeft } from "@do-it/scene-core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { useToast } from "@/lib/toast";
import { formatDeadline, pct, themeName } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { unpinLiveWallpaperTask, usePinnedLiveTaskId } from "@/lib/live-wallpaper";
import { dismissNotificationPrompt, requestConsentAndEnable, syncAllTaskReminders, useNotificationPrefs } from "@/lib/notifications";
import type { ReminderTask } from "@/lib/notifications-plan";
import { Button, Card, IconButton, Pill, ProgressBar } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { NotificationSettingsModal } from "@/components/NotificationSettingsModal";
import { colors, font, radius, space } from "@/lib/theme";

export default function Tasks() {
  const { session, signOut } = useSession();
  const toast = useToast();
  const pinnedLiveTaskId = usePinnedLiveTaskId();
  const { prefs, loaded: prefsLoaded } = useNotificationPrefs();
  const [notifOpen, setNotifOpen] = useState(false);
  const [enablingNotifs, setEnablingNotifs] = useState(false);
  const [tasks, setTasks] = useState<TaskSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(30_000);

  const reminderTasks = useMemo<ReminderTask[]>(
    () =>
      (tasks ?? []).map((t) => ({
        id: t.id,
        title: t.title,
        deadlineEnd: t.deadlineEnd,
        completed: !!t.completedAt,
        doneCount: t.doneCount,
        stepCount: t.stepCount,
      })),
    [tasks],
  );

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const nextTasks = await getTasks(supabase);
      setTasks(nextTasks);
      setFailed(false);
      if (pinnedLiveTaskId && !nextTasks.some((t) => t.id === pinnedLiveTaskId)) {
        void unpinLiveWallpaperTask().catch(() => {});
      }
      void syncAllTaskReminders(
        nextTasks.map((t) => ({
          id: t.id,
          title: t.title,
          deadlineEnd: t.deadlineEnd,
          completed: !!t.completedAt,
          doneCount: t.doneCount,
          stepCount: t.stepCount,
        })),
      ).catch(() => {});
    } catch (e) {
      setFailed(true);
      toast.error(e instanceof Error ? e.message : "Could not load your tasks.");
    } finally {
      setRefreshing(false);
    }
  }, [toast, pinnedLiveTaskId]);

  // Reload whenever the list comes back into view (e.g. after creating or editing a task).
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const confirmSignOut = () => {
    Alert.alert("Sign out?", session?.user.email ? `You're signed in as ${session.user.email}.` : undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => { signOut().catch(() => toast.error("Could not sign out. Please try again.")); } },
    ]);
  };

  const enableFromBanner = async () => {
    if (enablingNotifs) return;
    setEnablingNotifs(true);
    try {
      const res = await requestConsentAndEnable(reminderTasks);
      if (res.ok) {
        toast.info("Deadline reminders enabled.");
      } else if (!res.canAskAgain) {
        Alert.alert(
          "Allow notifications",
          "Notifications are disabled in Android settings. Open settings to allow Do-It reminders.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open settings", onPress: () => { Linking.openSettings().catch(() => {}); } },
          ],
        );
      } else {
        toast.error("Notification permission was declined.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not enable reminders.");
    } finally {
      setEnablingNotifs(false);
    }
  };

  const open = tasks?.filter((t) => !t.completedAt) ?? [];
  const done = tasks?.filter((t) => t.completedAt) ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo size={26} />
          <Text style={styles.brandText}>Do-It</Text>
        </View>
        <View style={styles.headerRight}>
          <IconButton label="Deadline reminders" onPress={() => setNotifOpen(true)}>
            <View>
              <Feather name="bell" size={20} color={prefs.enabled ? colors.accent : colors.text2} />
              {prefs.enabled && <View style={styles.bellDot} />}
            </View>
          </IconButton>
          <IconButton label="Account and sign out" onPress={confirmSignOut}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(session?.user.email ?? "?").slice(0, 1).toUpperCase()}</Text>
            </View>
          </IconButton>
        </View>
      </View>

      {tasks === null && !failed ? (
        <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
      ) : (
        <FlatList
          data={[...open, ...done]}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.elevated} />}
          ListHeaderComponent={
            <>
              <View style={styles.titleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Your tasks</Text>
                  {tasks && tasks.length > 0 && (
                    <Text style={styles.sub}>{open.length} in progress{done.length ? ` · ${done.length} done` : ""}</Text>
                  )}
                </View>
                {tasks && tasks.length > 0 && (
                  <Button label="New" onPress={() => router.push("/new")} icon={<Feather name="plus" size={16} color={colors.accentInk} />} style={{ minHeight: 40 }} />
                )}
              </View>
              {prefsLoaded && !prefs.enabled && !prefs.promptDismissed && tasks && tasks.length > 0 && (
                <Card style={styles.promptCard}>
                  <View style={styles.promptHead}>
                    <Feather name="bell" size={18} color={colors.accent} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.promptTitle}>Get deadline reminders?</Text>
                      <Text style={styles.promptSub}>Only if you want them — we'll nudge you before tasks are due.</Text>
                    </View>
                  </View>
                  <View style={styles.promptActions}>
                    <Button label="Not now" variant="ghost" onPress={() => { void dismissNotificationPrompt(); }} />
                    <Button label="Enable" onPress={enableFromBanner} loading={enablingNotifs} style={{ flex: 1 }} />
                  </View>
                </Card>
              )}
            </>
          }
          ListEmptyComponent={
            failed ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>Couldn't load your tasks</Text>
                <Text style={styles.emptyText}>Check your connection, then pull down to try again.</Text>
                <Button label="Try again" variant="secondary" onPress={() => load(true)} />
              </View>
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyMark}><Feather name="check-square" size={26} color={colors.accent} /></View>
                <Text style={styles.emptyTitle}>No tasks yet</Text>
                <Text style={styles.emptyText}>Break something into steps and watch it come together.</Text>
                <Button label="Create your first task" onPress={() => router.push("/new")} icon={<Feather name="plus" size={16} color={colors.accentInk} />} />
              </View>
            )
          }
          renderItem={({ item }) => <TaskRow task={item} now={now} isLive={item.id === pinnedLiveTaskId} />}
          ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        />
      )}

      <NotificationSettingsModal
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        tasks={reminderTasks}
        onError={toast.error}
        onInfo={toast.info}
      />
    </SafeAreaView>
  );
}

function TaskRow({ task, now, isLive }: { task: TaskSummary; now: Date; isLive: boolean }) {
  const complete = !!task.completedAt;
  const left = timeLeft(new Date(task.deadlineEnd), now);
  return (
    <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${task.title}, ${pct(task.progress)} done, ${complete ? "complete" : left.overdue ? "overdue" : `due ${formatDeadline(task.deadlineEnd)}`}`}
        style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.985 }], backgroundColor: colors.elevated }]}
      >
        <View style={styles.cardTop}>
          <Text style={[styles.cardTitle, complete && { color: colors.text2 }]} numberOfLines={2}>{task.title}</Text>
          <Text style={[styles.cardPct, complete && { color: colors.good }]}>{pct(task.progress)}</Text>
        </View>
        <ProgressBar value={task.progress} tint={complete ? colors.good : colors.accent} />
        <View style={styles.cardMeta}>
          <Feather name="clock" size={13} color={left.overdue && !complete ? colors.bad : colors.text3} />
          <Text style={[styles.metaText, left.overdue && !complete && { color: colors.bad }]} numberOfLines={1}>
            {formatDeadline(task.deadlineEnd)}{complete ? "" : ` · ${formatTimeLeft(left)}${left.overdue ? "" : " left"}`}
          </Text>
          <View style={{ flex: 1 }} />
          {isLive && <Pill tone="accent">Live</Pill>}
          <Pill>{themeName(task.themeId)}</Pill>
        </View>
        <Text style={styles.metaSteps}>{task.doneCount} of {task.stepCount} steps</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xl, paddingVertical: space.sm },
  headerRight: { flexDirection: "row", alignItems: "center", gap: space.xs },
  bellDot: { position: "absolute", top: -1, right: -1, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  brandText: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.accentInk, fontWeight: "700", fontSize: font.size.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: space.xl, paddingBottom: space.xxl * 2, flexGrow: 1 },
  titleRow: { flexDirection: "row", alignItems: "flex-end", gap: space.md, paddingTop: space.lg, paddingBottom: space.xl },
  title: { color: colors.text, fontSize: font.size.xxl, fontWeight: "700", letterSpacing: -0.6 },
  sub: { color: colors.text2, fontSize: font.size.sm, marginTop: 2, ...font.tabular },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg + 2, gap: space.md },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  cardTitle: { flex: 1, color: colors.text, fontSize: font.size.lg, fontWeight: "600", letterSpacing: -0.2 },
  cardPct: { color: colors.accent, fontSize: font.size.lg, fontWeight: "600", ...font.tabular },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: space.xs + 2 },
  metaText: { color: colors.text3, fontSize: font.size.sm, flexShrink: 1, ...font.tabular },
  metaSteps: { color: colors.text3, fontSize: font.size.xs, marginTop: -space.xs, ...font.tabular },
  empty: { alignItems: "center", gap: space.md, paddingTop: space.xxl * 2, paddingHorizontal: space.lg },
  emptyMark: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: space.sm },
  emptyTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: "600" },
  emptyText: { color: colors.text2, fontSize: font.size.md, textAlign: "center", marginBottom: space.sm, maxWidth: 300 },
  promptCard: { marginBottom: space.lg, gap: space.md, borderColor: "rgba(217,178,111,0.35)" },
  promptHead: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  promptTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  promptSub: { color: colors.text2, fontSize: font.size.sm },
  promptActions: { flexDirection: "row", gap: space.sm, alignItems: "center" },
});

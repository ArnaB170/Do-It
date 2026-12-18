import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, router, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { getTasks, updateTask, type TaskSummary } from "@do-it/data";
import { formatTimeLeft, timeLeft } from "@do-it/scene-core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { useToast } from "@/lib/toast";
import { formatDeadline, pct, themeName } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { countCompletedToday, pickTaskForMe, reschedulePresets, splitShortStack } from "@/lib/adhd-helpers";
import { useFocusPrefs } from "@/lib/preferences";
import { unpinLiveWallpaperTask, usePinnedLiveTaskId } from "@/lib/live-wallpaper";
import { dismissNotificationPrompt, requestConsentAndEnable, syncAllTaskReminders, useNotificationPrefs } from "@/lib/notifications";
import type { ReminderTask } from "@/lib/notifications-plan";
import { Button, Card, Eyebrow, IconButton, Pill, ProgressBar } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { FocusSettingsModal } from "@/components/FocusSettingsModal";
import { NotificationSettingsModal } from "@/components/NotificationSettingsModal";
import { colors, font, radius, space } from "@/lib/theme";

type ListEntry =
  | { kind: "task"; task: TaskSummary }
  | { kind: "later-toggle"; count: number }
  | { kind: "done-header"; count: number };

export default function Tasks() {
  const { session, signOut } = useSession();
  const toast = useToast();
  const pinnedLiveTaskId = usePinnedLiveTaskId();
  const { prefs, loaded: prefsLoaded } = useNotificationPrefs();
  const { prefs: focusPrefs } = useFocusPrefs();
  const [notifOpen, setNotifOpen] = useState(false);
  const [focusSettingsOpen, setFocusSettingsOpen] = useState(false);
  const [enablingNotifs, setEnablingNotifs] = useState(false);
  const [showLater, setShowLater] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickedReason, setPickedReason] = useState<string>("");
  const [tasks, setTasks] = useState<TaskSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(focusPrefs.calmMode || focusPrefs.hideTimer ? 60_000 : 30_000);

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

  const quickReschedule = async (task: TaskSummary, label: string, date: Date) => {
    try {
      const updated = await updateTask(supabase, task.id, { deadlineEnd: date });
      setTasks((prev) =>
        prev ? prev.map((t) => (t.id === task.id ? { ...t, deadlineEnd: updated.deadlineEnd } : t)) : prev,
      );
      toast.info(`Moved “${task.title}” to ${label.toLowerCase()}.`);
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reschedule the task.");
    }
  };

  const open = useMemo(() => tasks?.filter((t) => !t.completedAt) ?? [], [tasks]);
  const done = useMemo(() => tasks?.filter((t) => t.completedAt) ?? [], [tasks]);
  const doneToday = useMemo(() => countCompletedToday(done, now), [done, now]);
  const { focus, later } = useMemo(() => splitShortStack(open, pinnedLiveTaskId, 3), [open, pinnedLiveTaskId]);
  const pickedTask = useMemo(() => open.find((t) => t.id === pickedId) ?? null, [open, pickedId]);

  const handlePickForMe = () => {
    const res = pickTaskForMe(open, now, pickedId);
    if (!res) return;
    setPickedId(res.task.id);
    setPickedReason(res.reason);
  };

  const entries = useMemo<ListEntry[]>(() => {
    const list: ListEntry[] = focus.map((task) => ({ kind: "task", task }));
    if (later.length > 0) {
      list.push({ kind: "later-toggle", count: later.length });
      if (showLater) {
        for (const task of later) list.push({ kind: "task", task });
      }
    }
    if (done.length > 0) {
      list.push({ kind: "done-header", count: done.length });
      for (const task of done) list.push({ kind: "task", task });
    }
    return list;
  }, [focus, later, showLater, done]);

  const calmActive = focusPrefs.calmMode || focusPrefs.hideTimer;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo size={26} />
          <Text style={styles.brandText}>Do-It</Text>
        </View>
        <View style={styles.headerRight}>
          <IconButton label="Calm and focus preferences" onPress={() => setFocusSettingsOpen(true)}>
            <View>
              <Feather name="sliders" size={19} color={calmActive ? colors.accent : colors.text2} />
              {calmActive && <View style={styles.bellDot} />}
            </View>
          </IconButton>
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
          data={entries}
          keyExtractor={(item) =>
            item.kind === "task" ? item.task.id : item.kind === "later-toggle" ? "later-toggle" : "done-header"
          }
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.elevated} />}
          ListHeaderComponent={
            <>
              <View style={styles.titleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Your tasks</Text>
                  {tasks && tasks.length > 0 && (
                    <Text style={styles.sub}>
                      {open.length} in progress
                      {doneToday > 0 ? ` · ${doneToday} done today` : done.length ? ` · ${done.length} done` : ""}
                    </Text>
                  )}
                </View>
                {open.length >= 2 && (
                  <Button
                    label="Pick for me"
                    variant="secondary"
                    onPress={handlePickForMe}
                    icon={<Feather name="shuffle" size={14} color={colors.text} />}
                    style={{ minHeight: 40, paddingHorizontal: space.md }}
                  />
                )}
                {tasks && tasks.length > 0 && (
                  <Button label="New" onPress={() => router.push("/new")} icon={<Feather name="plus" size={16} color={colors.accentInk} />} style={{ minHeight: 40 }} />
                )}
              </View>

              {pickedTask && (
                <Card style={styles.pickCard}>
                  <View style={styles.pickTop}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Eyebrow>{pickedReason || "Suggested next"}</Eyebrow>
                      <Text style={styles.pickTitle} numberOfLines={2}>{pickedTask.title}</Text>
                    </View>
                    <IconButton label="Close suggestion" onPress={() => setPickedId(null)}>
                      <Feather name="x" size={16} color={colors.text3} />
                    </IconButton>
                  </View>
                  <View style={styles.promptActions}>
                    <Button
                      label="Open task"
                      onPress={() => router.push({ pathname: "/task/[id]", params: { id: pickedTask.id } })}
                      style={{ flex: 1 }}
                    />
                    {open.length >= 2 && (
                      <Button label="Another" variant="secondary" onPress={handlePickForMe} />
                    )}
                  </View>
                </Card>
              )}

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
          renderItem={({ item }) => {
            if (item.kind === "later-toggle") {
              return (
                <Pressable
                  onPress={() => setShowLater((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showLater }}
                  style={({ pressed }) => [styles.sectionToggle, pressed && { backgroundColor: colors.elevated }]}
                >
                  <Feather name={showLater ? "chevron-down" : "chevron-right"} size={16} color={colors.text2} />
                  <Text style={styles.sectionToggleText}>
                    {showLater ? `Hide later (${item.count})` : `Later (${item.count} more)`}
                  </Text>
                </Pressable>
              );
            }
            if (item.kind === "done-header") {
              return <Text style={styles.doneHeading}>Completed ({item.count})</Text>;
            }
            return (
              <TaskRow
                task={item.task}
                now={now}
                isLive={item.task.id === pinnedLiveTaskId}
                gentleOverdue={focusPrefs.gentleOverdue}
                hideTimer={focusPrefs.hideTimer}
                onReschedule={quickReschedule}
              />
            );
          }}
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

      <FocusSettingsModal
        visible={focusSettingsOpen}
        onClose={() => setFocusSettingsOpen(false)}
      />
    </SafeAreaView>
  );
}

function TaskRow({
  task,
  now,
  isLive,
  gentleOverdue,
  hideTimer,
  onReschedule,
}: {
  task: TaskSummary;
  now: Date;
  isLive: boolean;
  gentleOverdue: boolean;
  hideTimer: boolean;
  onReschedule: (task: TaskSummary, label: string, date: Date) => void;
}) {
  const complete = !!task.completedAt;
  const left = timeLeft(new Date(task.deadlineEnd), now);
  const showGentleRollover = !complete && left.overdue && gentleOverdue;
  const rolloverChips = showGentleRollover ? reschedulePresets(now).filter((p) => p.key !== "tonight").slice(0, 3) : [];

  return (
    <View style={styles.card}>
      <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${task.title}, ${pct(task.progress)} done, ${
            complete ? "complete" : showGentleRollover ? "needs a new date" : left.overdue ? "overdue" : `due ${formatDeadline(task.deadlineEnd)}`
          }`}
          style={({ pressed }) => [styles.cardBody, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, complete && { color: colors.text2 }]} numberOfLines={2}>{task.title}</Text>
            <Text style={[styles.cardPct, complete && { color: colors.good }]}>{pct(task.progress)}</Text>
          </View>
          <ProgressBar value={task.progress} tint={complete ? colors.good : colors.accent} />
          <View style={styles.cardMeta}>
            <Feather
              name="clock"
              size={13}
              color={left.overdue && !complete && !gentleOverdue ? colors.bad : colors.text3}
            />
            <Text
              style={[
                styles.metaText,
                left.overdue && !complete && !gentleOverdue && { color: colors.bad },
              ]}
              numberOfLines={1}
            >
              {complete
                ? formatDeadline(task.deadlineEnd)
                : hideTimer
                  ? formatDeadline(task.deadlineEnd)
                  : showGentleRollover
                    ? "Needs a new date"
                    : `${formatDeadline(task.deadlineEnd)} · ${formatTimeLeft(left)}${left.overdue ? "" : " left"}`}
            </Text>
            <View style={{ flex: 1 }} />
            {isLive && <Pill tone="accent">Live</Pill>}
            <Pill>{themeName(task.themeId)}</Pill>
          </View>
          <Text style={styles.metaSteps}>{task.doneCount} of {task.stepCount} steps</Text>
        </Pressable>
      </Link>

      {showGentleRollover && (
        <View style={styles.rolloverRow}>
          <Text style={styles.rolloverLabel}>Move:</Text>
          {rolloverChips.map((opt) => (
            <Pressable
              key={opt.key}
              onPress={() => onReschedule(task, opt.label, opt.date)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.rolloverChip, pressed && { backgroundColor: colors.accentSoft }]}
            >
              <Text style={styles.rolloverChipText}>{opt.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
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
  titleRow: { flexDirection: "row", alignItems: "flex-end", gap: space.sm, paddingTop: space.lg, paddingBottom: space.xl },
  title: { color: colors.text, fontSize: font.size.xxl, fontWeight: "700", letterSpacing: -0.6 },
  sub: { color: colors.text2, fontSize: font.size.sm, marginTop: 2, ...font.tabular },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg + 2, gap: space.md },
  cardBody: { gap: space.md },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  cardTitle: { flex: 1, color: colors.text, fontSize: font.size.lg, fontWeight: "600", letterSpacing: -0.2 },
  cardPct: { color: colors.accent, fontSize: font.size.lg, fontWeight: "600", ...font.tabular },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: space.xs + 2 },
  metaText: { color: colors.text3, fontSize: font.size.sm, flexShrink: 1, ...font.tabular },
  metaSteps: { color: colors.text3, fontSize: font.size.xs, marginTop: -space.xs, ...font.tabular },
  rolloverRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.xs + 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  rolloverLabel: { color: colors.text3, fontSize: font.size.xs, marginRight: 2 },
  rolloverChip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated, paddingHorizontal: space.sm + 2, paddingVertical: 4 },
  rolloverChipText: { color: colors.text, fontSize: font.size.xs, fontWeight: "500" },
  sectionToggle: { flexDirection: "row", alignItems: "center", gap: space.xs + 2, paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sectionToggleText: { color: colors.text2, fontSize: font.size.sm, fontWeight: "600" },
  doneHeading: { color: colors.text3, fontSize: font.size.xs, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8, marginTop: space.sm },
  pickCard: { marginBottom: space.lg, gap: space.md, borderColor: "rgba(217,178,111,0.4)" },
  pickTop: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  pickTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "600" },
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

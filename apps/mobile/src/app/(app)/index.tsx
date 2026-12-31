import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, router, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { getBlocksWithTasksForDate, getTasks, getUnfinishedFromPreviousDays, getWeeklyMainItems, setCurrentTask, toDateString, updateTask, type BlockWithTasks, type TaskSummary, type UnfinishedTask } from "@do-it/data";
import { blockUrgency, formatTimeLeft, timeLeft } from "@do-it/scene-core";
import { themes } from "@do-it/themes";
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
import { DeadlinePicker } from "@/components/DeadlinePicker";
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
  const [weeklyCount, setWeeklyCount] = useState(0);
  const [weeklyPreview, setWeeklyPreview] = useState<TaskSummary[]>([]);
  const [blocks, setBlocks] = useState<BlockWithTasks[]>([]);
  const [carryOver, setCarryOver] = useState<UnfinishedTask[]>([]);
  const [currentByBlock, setCurrentByBlock] = useState<Map<string, string | null>>(new Map());
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [weekLoadReady, setWeekLoadReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(focusPrefs.calmMode || focusPrefs.hideTimer ? 60_000 : 30_000);

  const reminderTasks = useMemo<ReminderTask[]>(
    () =>
      (tasks ?? []).filter((t) => !t.isWeeklyMain).map((t) => ({
        id: t.id,
        title: t.title,
        deadlineEnd: t.deadlineEnd,
        completed: !!t.completedAt,
        doneCount: t.doneCount,
        stepCount: t.stepCount,
      })),
    [tasks],
  );

  const dateTimeTasks = useMemo(() => {
    const seen = new Set<string>();
    return [...(tasks ?? [])].filter((task) => {
      if (seen.has(task.id)) return false;
      seen.add(task.id);
      return !task.completedAt && !task.isWeeklyMain;
    });
  }, [tasks]);
  const visibleTasks = useMemo(() => tasks ?? [], [tasks]);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const today = toDateString(new Date());
      const monday = new Date();
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      const weekStart = toDateString(monday);
      const [nextTasks, nextBlocks, nextCarryOver, nextWeekly] = await Promise.all([
        getTasks(supabase),
        getBlocksWithTasksForDate(supabase, today),
        getUnfinishedFromPreviousDays(supabase, today),
        getWeeklyMainItems(supabase, weekStart),
      ]);
      const datedWeekly = nextWeekly.filter((task) => !task.deadlineTbd);
      setWeeklyCount(datedWeekly.length);
      setWeeklyPreview(datedWeekly);
      setWeekLoadReady(true);
      setTasks(nextTasks.filter((task) => !task.isWeeklyMain || task.deadlineTbd));
      setBlocks(nextBlocks);
      setCarryOver(nextCarryOver);
      setCurrentByBlock(new Map(nextBlocks.map((block) => [block.id, block.currentTaskId])));
      setFailed(false);
      if (pinnedLiveTaskId && !nextTasks.some((t) => t.id === pinnedLiveTaskId && (!t.isWeeklyMain || t.deadlineTbd))) {
        void unpinLiveWallpaperTask().catch(() => {});
      }
      void syncAllTaskReminders(
        nextTasks.filter((t) => !t.isWeeklyMain || t.deadlineTbd).map((t) => ({
          id: t.id,
          title: t.title,
          deadlineEnd: t.deadlineEnd,
          completed: !!t.completedAt,
          doneCount: t.doneCount,
          stepCount: t.stepCount,
        })),
      ).catch(() => {});
    } catch (e) {
      setWeekLoadReady(false);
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

  const chooseCurrentTask = async (blockId: string, taskId: string) => {
    setSavingTaskId(taskId);
    try {
      await setCurrentTask(supabase, blockId, taskId);
      setCurrentByBlock((previous) => new Map(previous).set(blockId, taskId));
      toast.info("Set as the task to focus on now.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the block.");
    } finally {
      setSavingTaskId(null);
    }
  };

  const moveCarryOver = async (task: UnfinishedTask, deadlineEnd: Date) => {
    try {
      await updateTask(supabase, task.id, { deadlineEnd });
      setCarryOver((current) => current.filter((item) => item.id !== task.id));
      toast.info(`Moved “${task.title}” to ${deadlineEnd.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reschedule the task.");
    }
  };

  const keepCarryOverToday = async (task: UnfinishedTask) => {
    const deadlineEnd = new Date(now);
    deadlineEnd.setHours(23, 59, 59, 999);
    try {
      await updateTask(supabase, task.id, { deadlineEnd });
      setCarryOver((current) => current.filter((item) => item.id !== task.id));
      toast.info(`Keeping “${task.title}” on today’s list.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not keep the task for today.");
    }
  };

  const setTaskDeadline = async (task: TaskSummary, deadlineEnd: Date) => {
    try {
      await updateTask(supabase, task.id, { deadlineEnd, deadlineTbd: false });
      const replaceTask = (current: TaskSummary[]) => current.map((item) => item.id === task.id ? { ...item, deadlineEnd: deadlineEnd.toISOString(), deadlineTbd: false, isWeeklyMain: false } : item);
      setTasks((current) => current ? replaceTask(current) : current);
      toast.info(`Added a date for “${task.title}”.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the deadline.");
    }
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

  const needsDate = useMemo(() => visibleTasks.filter((t) => t.deadlineTbd && !t.completedAt), [visibleTasks]);
  const open = useMemo(() => dateTimeTasks.filter((t) => !t.deadlineTbd), [dateTimeTasks]);
  const done = useMemo(() => visibleTasks.filter((t) => t.completedAt), [visibleTasks]);
  const doneToday = useMemo(() => countCompletedToday(done, now), [done, now]);
  const { focus, later } = useMemo(() => splitShortStack(open.filter((task) => !task.isWeeklyMain), pinnedLiveTaskId, 3), [open, pinnedLiveTaskId]);
  const pickedTask = useMemo(() => open.find((t) => t.id === pickedId) ?? null, [open, pickedId]);

  const handlePickForMe = () => {
    const res = pickTaskForMe(open.filter((task) => !task.isWeeklyMain), now, pickedId);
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
              {weeklyPreview.length > 0 && (
                <View style={styles.surfaceSection}>
                  <View style={styles.surfaceHeading}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.surfaceTitle}>This week</Text>
                      <Text style={styles.surfaceHint}>Your weekly main things; pick any for today&apos;s plan.</Text>
                    </View>
                    <Button label="Edit" variant="secondary" onPress={() => router.push("/week")} style={{ minHeight: 38, paddingHorizontal: space.md }} />
                  </View>
                  {weeklyPreview.map((task) => (
                    <View key={task.id} style={[styles.surfaceCard, { borderColor: `${themeAccent(task.themeId)}55` }]}>
                      <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
                        <Pressable accessibilityRole="link"><Text style={styles.surfaceTaskTitle} numberOfLines={2}>{task.title}</Text></Pressable>
                      </Link>
                      <Text style={styles.surfaceHint}>{task.deadlineTbd ? "Date not known yet" : `Due ${formatDeadline(task.deadlineEnd)}`} · {task.doneCount}/{task.stepCount} steps done</Text>
                    </View>
                  ))}
                </View>
              )}
              {carryOver.length > 0 && (
                <View style={styles.surfaceSection}>
                  <View style={styles.surfaceHeading}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.surfaceTitle}>Still on your list</Text>
                      <Text style={styles.surfaceHint}>Keep these in today’s plan, or choose a later date.</Text>
                    </View>
                        <View style={styles.countPill}><Text style={styles.countPillText}>{carryOver.length}</Text></View>
                  </View>
                  {carryOver.map((task) => (
                    <View key={task.id} style={[styles.surfaceCard, { borderColor: `${themeAccent(task.themeId)}55` }]}>
                      <View style={styles.surfaceTaskTop}>
                        <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
                          <Pressable style={{ flex: 1 }} accessibilityRole="link">
                            <Text style={styles.surfaceTaskTitle} numberOfLines={2}>{task.title}</Text>
                          </Pressable>
                        </Link>
                        <Pressable onPress={() => void keepCarryOverToday(task)} accessibilityRole="button" accessibilityLabel={`Keep ${task.title} for today`} style={styles.keepTodayButton}>
                          <Text style={styles.keepTodayText}>Keep for today</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.surfaceHint}>From {task.fromDate ?? "an earlier day"} · {task.doneCount}/{task.stepCount} steps done</Text>
                      <PickNewDate label="Move to another day" onSave={(date) => void moveCarryOver(task, date)} minimumDate={tomorrow(now)} />
                    </View>
                  ))}
                </View>
              )}

              {needsDate.length > 0 && (
                <View style={styles.surfaceSection}>
                  <View style={styles.surfaceHeading}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.surfaceTitle}>Needs a date</Text>
                      <Text style={styles.surfaceHint}>Pick a due date when you know it. These stay out of today’s plan until then.</Text>
                    </View>
                    <Pill>{needsDate.length}</Pill>
                  </View>
                  {needsDate.map((task) => (
                    <View key={task.id} style={[styles.surfaceCard, { borderColor: `${themeAccent(task.themeId)}55` }]}>
                      <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
                        <Pressable accessibilityRole="link">
                          <Text style={styles.surfaceTaskTitle} numberOfLines={2}>{task.title}</Text>
                        </Pressable>
                      </Link>
                      <Text style={styles.surfaceHint}>{task.doneCount}/{task.stepCount} steps done</Text>
                      <PickNewDate label="Choose a date" onSave={(date) => void setTaskDeadline(task, date)} minimumDate={now} />
                    </View>
                  ))}
                </View>
              )}

              {blocks.length > 0 && (
                <View style={styles.timeline}>
                  <View style={styles.timelineHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.timelineTitle}>Today&apos;s timeline</Text>
                      <Text style={styles.timelineSub}>Your planned focus blocks</Text>
                    </View>
                    <Feather name="calendar" size={18} color={colors.accent} />
                  </View>
                  {blocks.map((block) => {
                    const urgency = blockUrgency(new Date(block.startAt), new Date(block.endAt), now);
                    const themeColor = block.tasks[0] ? themeAccent(block.tasks[0].themeId) : colors.accent;
                    return (
                      <View key={block.id} style={[styles.blockCard, { borderColor: `${themeColor}55`, backgroundColor: `${themeColor}0d` }]}>
                        <View style={styles.blockTop}>
                          <Text style={styles.blockTime}>{shortTime(block.startAt)}–{shortTime(block.endAt)}</Text>
                          <View style={[styles.urgencyPill, { borderColor: `${urgencyColor(urgency.kind)}66`, backgroundColor: `${urgencyColor(urgency.kind)}18` }]}>
                            <Text style={[styles.urgencyText, { color: urgencyColor(urgency.kind) }]}>{urgency.label}</Text>
                          </View>
                        </View>
                        {block.tasks.length === 0 ? (
                          <Text style={styles.blockEmpty}>No tasks assigned to this block yet.</Text>
                        ) : block.tasks.map((task) => {
                          const isCurrent = currentByBlock.get(block.id) === task.id;
                          return (
                            <View key={task.id} style={[styles.blockTask, isCurrent && styles.blockTaskCurrent]}>
                              <Link href={{ pathname: "/task/[id]", params: { id: task.id } }} asChild>
                                <Pressable style={styles.blockTaskLink} accessibilityRole="link">
                                  <Text style={styles.blockTaskTitle} numberOfLines={1}>{task.title}</Text>
                                  <Text style={styles.blockTaskMeta}>{task.doneCount}/{task.stepCount} steps · {pct(task.progress)}</Text>
                                </Pressable>
                              </Link>
                              {isCurrent ? (
                                <Pill tone="accent">Doing now</Pill>
                              ) : !task.completedAt && (
                                <Pressable accessibilityRole="button" onPress={() => void chooseCurrentTask(block.id, task.id)} disabled={savingTaskId === task.id} style={({ pressed }) => [styles.doNow, pressed && { opacity: 0.7 }]}>
                                  <Text style={styles.doNowText}>{savingTaskId === task.id ? "Saving…" : "Do this now"}</Text>
                                </Pressable>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              )}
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
                <Button label={weeklyCount ? `This week · ${weeklyCount}` : "This week"} variant="secondary" onPress={() => router.push("/week")} disabled={!weekLoadReady} icon={<Feather name="calendar" size={15} color={colors.text} />} style={{ minHeight: 40, paddingHorizontal: space.md }} />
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
                      <Text style={styles.promptSub}>Only if you want them — we&apos;ll nudge you before tasks are due.</Text>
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
                <Text style={styles.emptyTitle}>Couldn&apos;t load your tasks</Text>
                <Text style={styles.emptyText}>Check your connection, then pull down to try again.</Text>
                <Button label="Try again" variant="secondary" onPress={() => load(true)} />
              </View>
            ) : carryOver.length > 0 || needsDate.length > 0 ? <></> : (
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

function shortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function tomorrow(now: Date): Date {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next;
}

function PickNewDate({ label, onSave, minimumDate }: { label: string; onSave: (date: Date) => void; minimumDate: Date }) {
  const [date, setDate] = useState(() => {
    const next = new Date(minimumDate);
    next.setHours(18, 0, 0, 0);
    return next;
  });
  return (
    <View style={styles.pickDateRow}>
      <Text style={styles.pickDateLabel}>{label}</Text>
      <DeadlinePicker value={date} onChange={setDate} minimumDate={minimumDate} />
      <Button label="Save date" variant="secondary" onPress={() => onSave(date)} style={styles.saveDateButton} />
    </View>
  );
}

function urgencyColor(kind: ReturnType<typeof blockUrgency>["kind"]): string {
  if (kind === "overdue") return colors.bad;
  if (kind === "soon") return colors.warn;
  if (kind === "now") return colors.good;
  return colors.text3;
}

function themeAccent(themeId: string): string {
  const config = themes as Record<string, { meta?: { palette?: unknown[] } }>;
  const palette = config[themeId]?.meta?.palette;
  if (!palette) return colors.accent;
  for (let i = palette.length - 1; i >= 0; i -= 1) {
    const color = palette[i];
    if (typeof color === "string" && /^#[\da-f]{6}$/i.test(color)) return color;
  }
  return colors.accent;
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
  timeline: { gap: space.sm + 2, marginBottom: space.lg, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  surfaceSection: { gap: space.sm, marginBottom: space.lg },
  surfaceHeading: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xs },
  surfaceTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
  surfaceHint: { color: colors.text3, fontSize: font.size.xs },
  surfaceCard: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  countPill: { minWidth: 26, height: 26, paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  countPillText: { color: colors.text2, fontSize: font.size.xs, fontWeight: "700" },
  surfaceTaskTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  surfaceTaskTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  keepTodayButton: { borderWidth: 1, borderColor: "rgba(143,191,138,0.3)", backgroundColor: "rgba(143,191,138,0.08)", borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 5 },
  keepTodayText: { color: colors.good, fontSize: font.size.xs, fontWeight: "600" },
  pickDateRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm },
  pickDateLabel: { color: colors.text2, fontSize: font.size.xs, fontWeight: "600" },
  saveDateButton: { minHeight: 40, paddingHorizontal: space.md },
  timelineHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.xs, paddingBottom: space.xs },
  timelineTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
  timelineSub: { color: colors.text3, fontSize: font.size.xs, marginTop: 2 },
  blockCard: { gap: space.sm, padding: space.md, borderWidth: 1, borderRadius: radius.md },
  blockTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  blockTime: { color: colors.text2, fontSize: font.size.sm, fontWeight: "600", ...font.tabular },
  urgencyPill: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3 },
  urgencyText: { fontSize: font.size.xs, fontWeight: "700" },
  blockEmpty: { color: colors.text3, fontSize: font.size.xs },
  blockTask: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: radius.sm },
  blockTaskCurrent: { backgroundColor: colors.accentSoft },
  blockTaskLink: { flex: 1, minWidth: 0, gap: 2 },
  blockTaskTitle: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
  blockTaskMeta: { color: colors.text3, fontSize: font.size.xs },
  doNow: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated, borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 6 },
  doNowText: { color: colors.text2, fontSize: font.size.xs, fontWeight: "600" },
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

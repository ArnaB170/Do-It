import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { getTask, LIMITS, type Step, type Task } from "@do-it/data";
import { derive, formatTimeLeft, paceStatus, timeLeft } from "@do-it/scene-core";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast";
import { useSteps } from "@/lib/useSteps";
import { useNow } from "@/lib/useNow";
import { formatDeadline, pct, signedPct, themeName } from "@/lib/format";
import { Button, Card, Eyebrow, Field, Pill, ProgressBar } from "@/components/ui";
import { StepRow } from "@/components/StepRow";
import { SceneView, type SceneStep } from "@/components/SceneView";
import { WallpaperButton } from "@/components/WallpaperButton";
import { colors, font, space, toneColor } from "@/lib/theme";

type Load = { state: "loading" } | { state: "missing" } | { state: "error"; message: string } | { state: "ready"; task: Task };

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const fetchTask = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const task = await getTask(supabase, String(id));
      setLoad(task ? { state: "ready", task } : { state: "missing" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not load this task.";
      if (manual) toast.error(message);
      setLoad((l) => (l.state === "ready" ? l : { state: "error", message }));
    } finally {
      setRefreshing(false);
    }
  }, [id, toast]);

  useEffect(() => { fetchTask(); }, [fetchTask]);

  if (load.state === "loading") {
    return <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>;
  }
  if (load.state !== "ready") {
    return (
      <View style={[styles.center, { gap: space.md, padding: space.xl }]}>
        <Text style={styles.emptyTitle}>{load.state === "missing" ? "Task not found" : "Couldn't load this task"}</Text>
        <Text style={styles.emptyText}>{load.state === "missing" ? "It may have been deleted, or it belongs to another account." : load.message}</Text>
        <Button label={load.state === "missing" ? "Back to tasks" : "Try again"} variant="secondary" onPress={() => (load.state === "missing" ? router.back() : fetchTask(true))} />
      </View>
    );
  }
  return <TaskView task={load.task} refreshing={refreshing} onRefresh={() => fetchTask(true)} />;
}

function TaskView({ task, refreshing, onRefresh }: { task: Task; refreshing: boolean; onRefresh: () => void }) {
  const toast = useToast();
  const now = useNow(1000);
  const { steps, toggle, rename, add, remove } = useSteps(supabase, task.id, task.steps as Step[], toast.error);
  const [next, setNext] = useState("");
  const addRef = useRef<TextInputInstance>(null);

  // All progress/time math comes from the shared scene engine.
  const deadline = useMemo(() => ({ start: new Date(task.deadlineStart), end: new Date(task.deadlineEnd) }), [task.deadlineStart, task.deadlineEnd]);
  const d = derive(steps.map((s) => ({ id: s.id, label: s.label, done: s.done, weight: s.weight })), deadline, now);
  const status = paceStatus(d);
  const left = timeLeft(deadline.end, now);
  const tone = toneColor[status.tone];

  // What the scene WebView gets: saved steps only (temporary ids would make a step vanish and reappear).
  const sceneSteps = useMemo<SceneStep[]>(
    () => steps.filter((s) => !s.pending).map((s) => ({ id: s.id, label: s.label, done: s.done, weight: s.weight })),
    [steps],
  );
  const sceneDeadline = useMemo(() => ({ start: task.deadlineStart, end: task.deadlineEnd }), [task.deadlineStart, task.deadlineEnd]);

  const submitAdd = () => {
    const label = next.trim();
    if (!label) return;
    if (steps.length >= LIMITS.steps) { toast.error(`A task can have at most ${LIMITS.steps} steps.`); return; }
    add(label);
    setNext("");
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen options={{ title: "" }} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.elevated} />}
      >
        <SceneView themeId={task.themeId} steps={sceneSteps} deadline={sceneDeadline} title={task.title} progress={d.progress} />

        <View style={{ gap: space.sm }}>
          <Pill tone="accent">{themeName(task.themeId)}</Pill>
          <Text style={styles.title} accessibilityRole="header">{task.title}</Text>
          <Text style={styles.due}>Due {formatDeadline(task.deadlineEnd)}</Text>
        </View>

        <Card style={{ gap: space.lg }}>
          <View style={styles.hero}>
            <View style={{ flex: 1 }}>
              <Eyebrow>{d.finale ? "Finished" : left.overdue ? "Overdue by" : "Time left"}</Eyebrow>
              <Text
                style={[styles.countdown, left.overdue && !d.finale && { color: colors.bad }]}
                accessibilityLabel={d.finale ? "Task complete" : `${formatTimeLeft(left)}${left.overdue ? "" : " left"}`}
              >
                {d.finale ? "Done" : formatTimeLeft({ ...left, overdue: false })}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Eyebrow>Progress</Eyebrow>
              <Text style={styles.bigPct}>{pct(d.progress)}</Text>
            </View>
          </View>

          <View style={{ gap: space.sm }}>
            <ProgressBar value={d.progress} height={8} tint={d.finale ? colors.good : colors.accent} marker={d.finale ? undefined : d.timeUsed} />
            {!d.finale && <Text style={styles.markerNote}>The line marks how much of your time has passed.</Text>}
          </View>

          <View style={styles.stats}>
            <Stat label="Steps" value={`${d.doneCount}/${d.total}`} />
            <Stat label="Time used" value={pct(d.timeUsed)} />
            <View style={[styles.stat, { flex: 1.4 }]}>
              <Eyebrow>Pace</Eyebrow>
              <View style={styles.paceRow} accessibilityLabel={`Pace ${signedPct(d.pace)}, ${status.label}`}>
                <View style={[styles.paceDot, { backgroundColor: tone }]} />
                <Text style={[styles.statValue, { color: tone }]}>{signedPct(d.pace)}</Text>
              </View>
              <Text style={[styles.paceLabel, { color: tone }]}>{status.label}</Text>
            </View>
          </View>
        </Card>

        <WallpaperButton
          task={{ themeId: task.themeId, title: task.title, deadlineStart: task.deadlineStart, deadlineEnd: task.deadlineEnd, steps: sceneSteps }}
          onError={toast.error}
        />

        <Card style={{ gap: space.xs }}>
          <View style={styles.stepsHead}>
            <Text style={styles.cardTitle}>Steps</Text>
            <Text style={styles.count}>{d.doneCount} of {d.total}</Text>
          </View>
          {steps.length === 0 && <Text style={styles.emptyText}>No steps yet. Add the first one below.</Text>}
          {steps.map((s, i) => (
            <StepRow key={s.id} step={s} index={i} onToggle={toggle} onRename={rename} onDelete={remove} />
          ))}
          <View style={styles.addRow}>
            <View style={{ flex: 1 }}>
              <Field
                ref={addRef}
                value={next}
                onChangeText={setNext}
                placeholder="Add a step"
                maxLength={LIMITS.label}
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={submitAdd}
              />
            </View>
            <Button label="Add" variant="secondary" onPress={submitAdd} disabled={!next.trim()} icon={<Feather name="plus" size={16} color={colors.text} />} style={{ minHeight: 50 }} />
          </View>
          <Text style={styles.hint}>Tap a step to tick it. Long-press or use ⋯ to rename or delete.</Text>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Eyebrow>{label}</Eyebrow>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  scroll: { padding: space.xl, paddingTop: space.sm, gap: space.lg, paddingBottom: space.xxl * 2 },
  title: { color: colors.text, fontSize: font.size.xxl, fontWeight: "700", letterSpacing: -0.6 },
  due: { color: colors.text2, fontSize: font.size.sm, ...font.tabular },
  hero: { flexDirection: "row", alignItems: "flex-end", gap: space.md },
  countdown: { color: colors.text, fontSize: 34, fontWeight: "700", letterSpacing: -0.8, marginTop: 2, ...font.tabular },
  bigPct: { color: colors.accent, fontSize: 34, fontWeight: "700", letterSpacing: -0.8, marginTop: 2, ...font.tabular },
  markerNote: { color: colors.text3, fontSize: font.size.xs },
  stats: { flexDirection: "row", gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.lg },
  stat: { flex: 1, gap: 3 },
  statValue: { color: colors.text, fontSize: font.size.lg, fontWeight: "600", ...font.tabular },
  paceRow: { flexDirection: "row", alignItems: "center", gap: space.xs + 2 },
  paceDot: { width: 8, height: 8, borderRadius: 4 },
  paceLabel: { fontSize: font.size.xs, fontWeight: "500" },
  stepsHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: space.xs },
  cardTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  count: { color: colors.text3, fontSize: font.size.sm, ...font.tabular },
  addRow: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", marginTop: space.sm },
  hint: { color: colors.text3, fontSize: font.size.xs, marginTop: space.sm },
  emptyTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: "600", textAlign: "center" },
  emptyText: { color: colors.text2, fontSize: font.size.md, textAlign: "center", paddingVertical: space.sm },
});

import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { createTask, getTasks, getWeeklyMainItems, toDateString, updateTask, type TaskSummary } from "@do-it/data";
import { createWeeklyIntakeParser, type WeeklyMainThing } from "@do-it/planner";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast";
import { DeadlinePicker } from "@/components/DeadlinePicker";
import { Button, Card, Field } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

interface DraftThing {
  key: number;
  title: string;
  dueDate: Date;
  deadlineTbd: boolean;
  estimate: string;
  existingId?: string;
}

let draftKey = 0;

function weekStartDate(now: Date): Date {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function dateFromTask(task: TaskSummary): Date {
  const parsed = new Date(task.deadlineEnd);
  if (task.deadlineTbd || !Number.isFinite(parsed.getTime()) || parsed.getFullYear() >= 2099) {
    const fallback = new Date();
    fallback.setHours(18, 0, 0, 0);
    return fallback;
  }
  return parsed;
}

function weekLabel(start: Date): string {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const format = (date: Date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${format(start)}–${format(end)}`;
}

export default function WeeklyIntakeScreen() {
  const toast = useToast();
  const weekStart = useMemo(() => weekStartDate(new Date()), []);
  const weekStartKey = useMemo(() => toDateString(weekStart), [weekStart]);
  const weekEndKey = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return toDateString(end);
  }, [weekStart]);
  const [items, setItems] = useState<DraftThing[]>([]);
  const [loadedWeeklyIds, setLoadedWeeklyIds] = useState<string[]>([]);
  const [loadedExistingItems, setLoadedExistingItems] = useState<DraftThing[]>([]);
  const [weeklyLoadReady, setWeeklyLoadReady] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openTasks, setOpenTasks] = useState<TaskSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const parser = useMemo(() => createWeeklyIntakeParser(), []);

  const load = useCallback(async () => {
    try {
      const [weekly, allTasks] = await Promise.all([getWeeklyMainItems(supabase, weekStartKey), getTasks(supabase)]);
      setLoadedWeeklyIds(weekly.map((task) => task.id));
      setWeeklyLoadReady(true);
      setLoadError(null);
      const savedExistingItems = weekly.map((task) => ({
        key: ++draftKey,
        title: task.title,
        dueDate: dateFromTask(task),
        deadlineTbd: task.deadlineTbd,
        estimate: task.estimateMinutes ? String(task.estimateMinutes) : "",
        existingId: task.id,
      }));
      setItems(savedExistingItems);
      setLoadedExistingItems(savedExistingItems);
      setOpenTasks(allTasks.filter((task) => !task.completedAt && !task.isWeeklyMain && !task.deadlineTbd));
      setSaveError(null);
      setLoaded(true);
    } catch (error) {
      setWeeklyLoadReady(false);
      setLoadError(error instanceof Error ? error.message : "Could not load this week.");
      toast.error(error instanceof Error ? error.message : "Could not load this week.");
      setLoaded(true);
    }
  }, [toast, weekStartKey]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const update = (key: number, patch: Partial<DraftThing>) => setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));

  const removeItem = (key: number) => {
    const removed = items.find((entry) => entry.key === key);
    setItems((current) => current.filter((entry) => entry.key !== key));
    if (removed?.existingId) setLoadedWeeklyIds((ids) => ids.filter((id) => id !== removed.existingId));
  };

  const addItem = (task?: TaskSummary) => {
    if (items.length >= 20) return;
    setItems((current) => [...current, {
      key: ++draftKey,
      title: task?.title ?? "",
      dueDate: task ? dateFromTask(task) : new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 4, 18),
      deadlineTbd: task?.deadlineTbd ?? false,
      estimate: task?.estimateMinutes ? String(task.estimateMinutes) : "",
      existingId: task?.id,
    }]);
  };

  const save = async () => {
    if (saving) return;
    setSaveError(null);
    const parsed = parser.parseWeekly({
      weekStart: weekStartKey,
      mainThings: items.map((item): WeeklyMainThing => ({
        title: item.title,
        due: item.deadlineTbd ? undefined : toDateString(item.dueDate),
        deadlineTbd: item.deadlineTbd,
        estimateMinutes: item.estimate ? Number(item.estimate) : null,
      })),
    });
    if (parsed.items.some((item) => !item.deadlineTbd && !item.due)) {
      setSaveError("Choose a due date, or mark the item as date not known yet.");
      return;
    }
    setSaving(true);
    try {
      const nonEmptyDrafts = items.filter((item) => item.title.trim()).slice(0, parsed.items.length);
      const savedIds = new Set<string>();
      for (const [index, item] of parsed.items.entries()) {
        const source = nonEmptyDrafts[index];
        if (!source) continue;
        const end = item.deadlineTbd ? new Date(Date.UTC(2099, 11, 31)) : new Date(item.due ? `${item.due}T12:00:00` : source.dueDate);
        end.setHours(23, 59, 59, 0);
        const estimate = item.estimateMinutes && Number.isFinite(item.estimateMinutes) ? Math.round(item.estimateMinutes) : null;
        if (source.existingId) {
          await updateTask(supabase, source.existingId, { title: item.title, deadlineEnd: end, deadlineTbd: !!item.deadlineTbd, isWeeklyMain: true, estimateMinutes: estimate });
          savedIds.add(source.existingId);
        } else {
          savedIds.add(await createTask(supabase, { title: item.title, deadlineEnd: end, deadlineTbd: !!item.deadlineTbd, isWeeklyMain: true, estimateMinutes: estimate, themeId: "bonsai", steps: [{ label: "Work on it" }] }));
        }
      }
      for (const id of loadedWeeklyIds) {
        if (!savedIds.has(id)) {
          const old = loadedExistingItems.find((item) => item.existingId === id);
          if (old?.deadlineTbd) await updateTask(supabase, id, { isWeeklyMain: false });
          else if (old) {
            const restored = new Date(`${toDateString(old?.dueDate ?? new Date())}T12:00:00`);
            restored.setHours(23, 59, 59, 0);
            await updateTask(supabase, id, { isWeeklyMain: false, deadlineEnd: restored });
          }
        }
      }
      toast.info("This week’s main things are saved.");
      setSummary(parsed.summary);
      setLoadedWeeklyIds([...savedIds]);
      setLoadedExistingItems(items.filter((item) => item.title.trim()));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save this week’s priorities.");
    } finally {
      setSaving(false);
    }
  };

  const weekEnd = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return end;
  }, [weekStart]);
  const suggestions = openTasks.filter((task) => {
    if (task.isWeeklyMain || task.deadlineTbd || items.some((item) => item.existingId === task.id)) return false;
    const due = toDateString(dateFromTask(task));
    return due >= weekStartKey && due < weekEndKey;
  }).slice(0, 8);

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">This week</Text>
        <Text style={styles.subtitle}>{weekLabel(weekStart)} · Choose a few priorities, not a perfect plan.</Text>
      </View>

      <Card style={{ gap: space.md }}>
        <View style={styles.cardHeading}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.cardTitle}>What matters this week?</Text>
            <Text style={styles.hint}>Add outcomes and due dates, or mark a date as not known yet. Jarvis will include these in daily planning.</Text>
          </View>
          <View style={styles.countPill}><Text style={styles.countText}>{items.length}</Text></View>
        </View>

        {!loaded ? <Text style={styles.hint}>Loading your week…</Text> : items.length === 0 ? <Text style={styles.hint}>No main things yet. Add one to start.</Text> : items.map((item, index) => (
          <View key={item.key} style={styles.itemCard}>
            <View style={styles.itemHeading}>
              <Text style={styles.itemIndex}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Field label={`Main thing ${index + 1}`} value={item.title} onChangeText={(title) => update(item.key, { title })} placeholder="e.g. Submit the project proposal" maxLength={120} returnKeyType="next" />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove main thing ${item.title || index + 1}`} onPress={() => removeItem(item.key)} style={styles.removeButton}>
                <Feather name="x" size={17} color={colors.text3} />
              </Pressable>
            </View>
            {!item.deadlineTbd && <View style={{ gap: space.xs }}>
              <Text style={styles.fieldLabel}>Due by</Text>
              <DeadlinePicker value={item.dueDate} onChange={(dueDate) => update(item.key, { dueDate })} minimumDate={weekStart} maximumDate={new Date(weekEnd.getTime() - 1)} />
            </View>}
            <Field label="Effort estimate (minutes, optional)" value={item.estimate} onChangeText={(estimate) => update(item.key, { estimate })} keyboardType="number-pad" placeholder="Auto from steps" />
            <View style={styles.options}>
              <CheckOption label="Date not known yet" value={item.deadlineTbd} onChange={(deadlineTbd) => update(item.key, { deadlineTbd })} />
            </View>
          </View>
        ))}

        <Button label="Add a main thing" variant="secondary" onPress={() => addItem()} disabled={items.length >= 20} icon={<Feather name="plus" size={16} color={colors.text} />} />
        {summary && <Text style={styles.success}>{summary}</Text>}
        {saveError && <Text style={styles.error} accessibilityRole="alert">{saveError}</Text>}
        {loadError && <View style={styles.loadError}>
          <Text style={styles.error}>Could not load existing priorities. Retry before saving to avoid overwriting them. {loadError}</Text>
          <Button label="Retry loading" variant="secondary" onPress={() => void load()} />
        </View>}
        <Button label="Save this week" onPress={() => void save()} loading={saving} disabled={!loaded || !weeklyLoadReady} />
      </Card>

      {summary && <Card style={{ gap: space.sm }}>
        <Text style={styles.cardTitle}>Saved priorities</Text>
        {loadedExistingItems.map((item) => (
          <View key={item.key} style={styles.savedItem}>
            <Text style={styles.suggestionTitle}>{item.title}</Text>
            <Text style={styles.savedMeta}>{item.deadlineTbd ? "Date not known yet" : item.dueDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</Text>
          </View>
        ))}
      </Card>}

      {suggestions.length > 0 && <Card style={{ gap: space.md }}>
        <View style={{ gap: 3 }}>
          <Text style={styles.cardTitle}>Pull from open tasks</Text>
          <Text style={styles.hint}>Add an existing task instead of retyping it.</Text>
        </View>
        {suggestions.map((task) => (
          <View key={task.id} style={styles.suggestion}>
            <Text style={styles.suggestionTitle} numberOfLines={2}>{task.title}</Text>
            <Button label="Add" variant="secondary" onPress={() => addItem(task)} disabled={items.length >= 20} style={styles.addButton} />
          </View>
        ))}
      </Card>}

      <Button label="Continue to today’s plan" variant="ghost" onPress={() => router.replace("/")} icon={<Feather name="arrow-right" size={16} color={colors.text} />} />
    </ScrollView>
  );
}

function CheckOption({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="checkbox" accessibilityState={{ checked: value }} style={styles.option}>
      <View style={[styles.checkbox, value && styles.checkboxOn]}>{value && <Feather name="check" size={12} color={colors.accentInk} />}</View>
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.xl, paddingBottom: space.xxl * 2, gap: space.lg },
  heading: { gap: space.xs, paddingTop: space.md },
  title: { color: colors.text, fontSize: font.size.xxl, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { color: colors.text2, fontSize: font.size.sm },
  cardHeading: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  cardTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
  hint: { color: colors.text3, fontSize: font.size.sm, lineHeight: 19 },
  countPill: { minWidth: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.elevated },
  countText: { color: colors.text2, fontSize: font.size.xs, fontWeight: "700" },
  itemCard: { gap: space.md, padding: space.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bg },
  itemHeading: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  itemIndex: { color: colors.accent, fontSize: font.size.sm, fontWeight: "700", paddingTop: space.lg },
  removeButton: { width: 36, height: 42, alignItems: "center", justifyContent: "center" },
  fieldLabel: { color: colors.text3, fontSize: font.size.xs },
  options: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  option: { flexDirection: "row", alignItems: "center", gap: space.xs + 2, paddingVertical: space.xs },
  checkbox: { width: 20, height: 20, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 5, alignItems: "center", justifyContent: "center" },
  checkboxOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  optionText: { color: colors.text2, fontSize: font.size.xs },
  suggestion: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs },
  suggestionTitle: { flex: 1, color: colors.text2, fontSize: font.size.sm },
  addButton: { minHeight: 40, paddingHorizontal: space.md },
  success: { color: colors.good, fontSize: font.size.sm, fontWeight: "600" },
  error: { color: colors.bad, fontSize: font.size.sm, lineHeight: 19 },
  loadError: { gap: space.sm },
  savedItem: { gap: 3, padding: space.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bg },
  savedMeta: { color: colors.text3, fontSize: font.size.xs },
});

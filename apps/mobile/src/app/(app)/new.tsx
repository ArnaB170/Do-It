import { useMemo, useRef, useState, useEffect } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { createTask, LIMITS, validateNewTask, type ThemeId } from "@do-it/data";
import { supabase } from "@/lib/supabase";
import { syncSingleTaskReminders } from "@/lib/notifications";
import { useToast } from "@/lib/toast";
import { THEME_CHOICES, splitSteps } from "@/lib/format";
import { refreshThemeCatalog, useThemeCatalog } from "@/lib/theme-catalog";
import { mergeThemeChoices } from "@/lib/theme-catalog-plan";
import { Button, Card, Field, IconButton } from "@/components/ui";
import { DeadlinePicker } from "@/components/DeadlinePicker";
import { colors, font, radius, space } from "@/lib/theme";

function at(daysAhead: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return d;
}
const PRESETS: { label: string; make: () => Date }[] = [
  { label: "Tonight", make: () => at(0, 21) },
  { label: "Tomorrow", make: () => at(1, 18) },
  { label: "In 3 days", make: () => at(3, 18) },
  { label: "In a week", make: () => at(7, 18) },
];

interface Draft { key: string; label: string }
let seq = 0;
const draft = (label: string): Draft => ({ key: `d${++seq}`, label });

export default function NewTask() {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState(() => at(1, 18));
  const [themeId, setThemeId] = useState<ThemeId>("bonsai");
  const [steps, setSteps] = useState<Draft[]>([]);
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const stepInput = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const minDate = useMemo(() => new Date(), []);
  const remoteThemes = useThemeCatalog();
  const themeChoices = useMemo(() => mergeThemeChoices(THEME_CHOICES, remoteThemes), [remoteThemes]);
  useEffect(() => { void refreshThemeCatalog(); }, []);

  const addFrom = (text: string) => {
    const labels = splitSteps(text).map((l) => l.slice(0, LIMITS.label));
    if (!labels.length) return;
    setSteps((s) => [...s, ...labels.map(draft)].slice(0, LIMITS.steps));
    setNext("");
    setErrors((e) => ({ ...e, steps: "" }));
  };

  // Pasting a multi-line list adds one step per line.
  const onChangeNext = (t: string) => (/\n/.test(t) ? addFrom(t) : setNext(t));

  async function submit() {
    if (saving) return;
    const pending = next.trim() ? [...steps, draft(next.trim())] : steps;
    const input = { title, deadlineEnd: deadline, themeId, steps: pending.map((s) => ({ label: s.label })) };
    const found = validateNewTask(input);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const id = await createTask(supabase, input);
      void syncSingleTaskReminders({
        id,
        title: title.trim(),
        deadlineEnd: deadline.toISOString(),
        completed: false,
        doneCount: 0,
        stepCount: pending.length,
      }).catch(() => {});
      router.replace({ pathname: "/task/[id]", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the task. Please try again.");
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding" keyboardVerticalOffset={96}>
      <ScrollView ref={scrollRef} onLayout={() => { if (stepInput.current?.isFocused()) scrollRef.current?.scrollToEnd(); }} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>Name it, set a deadline, pick a scene and list the steps.</Text>

        <Card style={{ gap: space.lg }}>
          <Field
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Launch the portfolio site"
            maxLength={LIMITS.title}
            returnKeyType="next"
            onSubmitEditing={() => stepInput.current?.focus()}
            error={errors.title || null}
          />
          <View style={{ gap: space.sm }}>
            <Text style={styles.label}>Deadline</Text>
            <DeadlinePicker value={deadline} onChange={setDeadline} minimumDate={minDate} />
            <View style={styles.chips}>
              {PRESETS.map((p) => (
                <Pressable key={p.label} onPress={() => setDeadline(p.make())} accessibilityRole="button" style={({ pressed }) => [styles.chip, pressed && { backgroundColor: colors.elevated }]}>
                  <Text style={styles.chipText}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
            {!!errors.deadlineEnd && <Text style={styles.error}>{errors.deadlineEnd}</Text>}
          </View>
        </Card>

        <Card style={{ gap: space.md }}>
          <Text style={styles.cardTitle}>Scene</Text>
          <View style={{ gap: space.sm }} accessibilityRole="radiogroup">
            {themeChoices.map((t) => {
              const active = t.id === themeId;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setThemeId(t.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [styles.option, active && styles.optionActive, pressed && !active && { backgroundColor: colors.elevated }]}
                >
                  <View style={[styles.radio, active && styles.radioActive]}>{active && <View style={styles.radioDot} />}</View>
                  <Text style={[styles.optionText, active && { color: colors.text }]}>{t.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={{ gap: space.md }}>
          <View style={styles.stepsHead}>
            <Text style={styles.cardTitle}>Steps</Text>
            <Text style={styles.count}>{steps.length}</Text>
          </View>
          {steps.map((s, i) => (
            <View key={s.key} style={styles.stepRow}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepLabel}>{s.label}</Text>
              <IconButton label={`Remove step ${s.label}`} onPress={() => setSteps((list) => list.filter((x) => x.key !== s.key))}>
                <Feather name="x" size={16} color={colors.text3} />
              </IconButton>
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Field
                ref={stepInput}
                value={next}
                onChangeText={onChangeNext}
                placeholder={steps.length ? "Add another step" : "First step"}
                maxLength={LIMITS.label * 20}
                multiline
                onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 300)}
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={() => addFrom(next)}
              />
            </View>
            <Button label="Add" variant="secondary" onPress={() => { addFrom(next); stepInput.current?.focus(); }} disabled={!next.trim()} style={{ minHeight: 50 }} />
          </View>
          {errors.steps ? <Text style={styles.error}>{errors.steps}</Text> : <Text style={styles.hint}>Tip: paste a list to add several steps at once.</Text>}
        </Card>

        <View style={styles.actions}>
          <Button label="Cancel" variant="ghost" onPress={() => router.back()} />
          <Button label="Start task" onPress={submit} loading={saving} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.xl, gap: space.lg, paddingBottom: space.xxl * 2 },
  lead: { color: colors.text2, fontSize: font.size.md },
  label: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
  cardTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md, paddingVertical: space.sm - 1 },
  chipText: { color: colors.text2, fontSize: font.size.sm },
  option: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50, paddingHorizontal: space.md + 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  optionActive: { borderColor: "rgba(217,178,111,0.55)", backgroundColor: colors.accentSoft },
  optionText: { color: colors.text2, fontSize: font.size.md, fontWeight: "500" },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.text3, alignItems: "center", justifyContent: "center" },
  radioActive: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  stepsHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  count: { color: colors.text3, fontSize: font.size.sm, ...font.tabular },
  stepRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 40 },
  stepNum: { width: 20, color: colors.text3, fontSize: font.size.sm, textAlign: "right", ...font.tabular },
  stepLabel: { flex: 1, color: colors.text, fontSize: font.size.md },
  error: { color: colors.bad, fontSize: font.size.sm },
  hint: { color: colors.text3, fontSize: font.size.sm },
  actions: { flexDirection: "row", gap: space.md, alignItems: "center" },
});

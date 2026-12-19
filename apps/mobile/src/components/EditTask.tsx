import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { updateTask, type TaskBase, type TaskPatch, type ThemeId } from "@do-it/data";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast";
import { THEME_CHOICES } from "@/lib/format";
import { refreshThemeCatalog, useThemeCatalog } from "@/lib/theme-catalog";
import { mergeThemeChoices } from "@/lib/theme-catalog-plan";
import { Button, Card, Field } from "@/components/ui";
import { DeadlinePicker } from "@/components/DeadlinePicker";
import { colors, font, radius, space } from "@/lib/theme";

/** Change a saved task's title, deadline and scene. */
export function EditTask({ task, onSaved, onCancel }: { task: TaskBase; onSaved: (t: TaskBase) => void; onCancel: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(task.title);
  const [deadline, setDeadline] = useState(() => new Date(task.deadlineEnd));
  const [themeId, setThemeId] = useState<ThemeId>(task.themeId);
  const [saving, setSaving] = useState(false);
  const remoteThemes = useThemeCatalog();
  const themeChoices = useMemo(() => mergeThemeChoices(THEME_CHOICES, remoteThemes), [remoteThemes]);
  useEffect(() => { void refreshThemeCatalog(); }, []);

  async function save() {
    if (!title.trim()) return toast.error("Give the task a title.");
    const patch: TaskPatch = { title, themeId };
    // Only check the deadline if it was changed, so an overdue task can still be renamed.
    if (deadline.getTime() !== new Date(task.deadlineEnd).getTime()) {
      if (deadline.getTime() <= Date.now()) return toast.error("The deadline must be in the future.");
      patch.deadlineEnd = deadline;
    }
    setSaving(true);
    try {
      onSaved(await updateTask(supabase, task.id, patch));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the task.");
      setSaving(false);
    }
  }

  return (
    <Card style={{ gap: space.lg }}>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} returnKeyType="done" />
      <DeadlinePicker value={deadline} onChange={setDeadline} />
      <View style={styles.chips} accessibilityRole="radiogroup">
        {themeChoices.map((t) => (
          <Pressable key={t.id} onPress={() => setThemeId(t.id)} accessibilityRole="radio" accessibilityState={{ selected: t.id === themeId }} style={[styles.chip, t.id === themeId && styles.chipActive]}>
            <Text style={styles.chipText}>{t.name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Cancel" variant="ghost" onPress={onCancel} disabled={saving} />
        <Button label="Save changes" onPress={save} loading={saving} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md, paddingVertical: space.sm },
  chipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { color: colors.text, fontSize: font.size.sm },
  actions: { flexDirection: "row", gap: space.md },
});

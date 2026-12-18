import { memo, useEffect, useRef, useState } from "react";
import { Alert, Animated, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { LIMITS } from "@do-it/data";
import type { UiStep } from "@/lib/step-store";
import { colors, font, radius, space } from "@/lib/theme";

interface Props {
  step: UiStep;
  index: number;
  calm?: boolean;
  onToggle: (id: string, done: boolean) => void;
  onRename: (id: string, label: string) => void;
  onDelete: (id: string) => void;
}

export const StepRow = memo(function StepRow({ step, index, calm = false, onToggle, onRename, onDelete }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(step.label);
  const pop = useRef(new Animated.Value(step.done ? 1 : 0)).current;

  useEffect(() => {
    if (calm) {
      pop.setValue(step.done ? 1 : 0);
      return;
    }
    Animated.spring(pop, { toValue: step.done ? 1 : 0, useNativeDriver: true, speed: 28, bounciness: 8 }).start();
  }, [step.done, calm, pop]);
  useEffect(() => { if (!editing) setText(step.label); }, [step.label, editing]);

  const toggle = () => {
    if (step.pending) return;
    if (!calm) Haptics.selectionAsync().catch(() => {});
    onToggle(step.id, !step.done);
  };
  const commit = () => {
    setEditing(false);
    if (text.trim() && text.trim() !== step.label) onRename(step.id, text);
    else setText(step.label);
  };
  const menu = () => {
    if (step.pending) return;
    Alert.alert(step.label, undefined, [
      { text: "Rename", onPress: () => setEditing(true) },
      { text: "Delete", style: "destructive", onPress: () => onDelete(step.id) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <View style={[styles.row, step.pending && { opacity: 0.6 }]}>
      <Pressable
        onPress={toggle}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: step.done, disabled: !!step.pending }}
        accessibilityLabel={step.label}
        accessibilityHint={step.done ? "Marks the step as not done" : "Marks the step as done"}
        style={({ pressed }) => [styles.box, step.done && styles.boxDone, pressed && { transform: [{ scale: 0.9 }] }]}
      >
        <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <Feather name="check" size={15} color={colors.accentInk} />
        </Animated.View>
      </Pressable>

      {editing ? (
        <TextInput
          value={text}
          onChangeText={setText}
          autoFocus
          onBlur={commit}
          onSubmitEditing={commit}
          returnKeyType="done"
          maxLength={LIMITS.label}
          selectionColor={colors.accent}
          keyboardAppearance="dark"
          style={styles.edit}
          accessibilityLabel={`Rename step ${index + 1}`}
        />
      ) : (
        <Pressable onPress={toggle} onLongPress={() => !step.pending && setEditing(true)} style={styles.labelWrap} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={[styles.label, step.done && styles.labelDone]}>{step.label}</Text>
        </Pressable>
      )}

      <Pressable onPress={menu} hitSlop={10} accessibilityRole="button" accessibilityLabel={`More actions for ${step.label}`} style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.elevated }]}>
        <Feather name="more-horizontal" size={18} color={colors.text3} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingVertical: space.xs },
  box: { width: 26, height: 26, borderRadius: radius.sm - 1, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  boxDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  labelWrap: { flex: 1, paddingVertical: space.sm },
  label: { color: colors.text, fontSize: font.size.md + 1 },
  labelDone: { color: colors.text3, textDecorationLine: "line-through" },
  edit: { flex: 1, color: colors.text, fontSize: font.size.md + 1, paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.bg },
  more: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});

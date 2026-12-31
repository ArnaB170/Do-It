import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { colors, font, radius, space } from "@/lib/theme";

/** Native date + time pickers: inline compact pickers on iOS, system dialogs on Android. */
export function DeadlinePicker({ value, onChange, minimumDate, maximumDate }: { value: Date; onChange: (d: Date) => void; minimumDate?: Date; maximumDate?: Date }) {
  // Combine the picked part (date or time) with the other part of the current value.
  const merge = (picked: Date, part: "date" | "time") => {
    const next = new Date(value);
    if (part === "date") next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    onChange(next);
  };

  if (Platform.OS === "ios") {
    return (
      <View style={styles.row}>
        <DateTimePicker
          value={value}
          mode="date"
          display="compact"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          themeVariant="dark"
          accentColor={colors.accent}
          onValueChange={(_, d) => merge(d, "date")}
          accessibilityLabel="Deadline date"
        />
        <DateTimePicker
          value={value}
          mode="time"
          display="compact"
          themeVariant="dark"
          accentColor={colors.accent}
          onValueChange={(_, d) => merge(d, "time")}
          accessibilityLabel="Deadline time"
        />
      </View>
    );
  }

  const open = (mode: "date" | "time") =>
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: false,
      minimumDate: mode === "date" ? minimumDate : undefined,
      maximumDate: mode === "date" ? maximumDate : undefined,
      onValueChange: (_, d) => merge(d, mode),
    });

  return (
    <View style={styles.row}>
      <PickerButton icon="calendar" label={value.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} onPress={() => open("date")} a11y="Change deadline date" />
      <PickerButton icon="clock" label={value.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} onPress={() => open("time")} a11y="Change deadline time" />
    </View>
  );
}

function PickerButton({ icon, label, onPress, a11y }: { icon: "calendar" | "clock"; label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${a11y}, currently ${label}`}
      style={({ pressed }) => [styles.btn, pressed && { backgroundColor: colors.elevated }]}
    >
      <Feather name={icon} size={16} color={colors.text2} />
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  btn: {
    flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48, paddingHorizontal: space.md + 2,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  btnText: { color: colors.text, fontSize: font.size.md, ...font.tabular },
});

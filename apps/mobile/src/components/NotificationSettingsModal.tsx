import { useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { REMINDER_OFFSETS, type NotificationTone, type ReminderOffsetKey, type ReminderTask } from "@/lib/notifications-plan";
import {
  disableNotifications,
  requestConsentAndEnable,
  sendTestNotificationAsync,
  setNotificationTone,
  setReminderOffsets,
  useNotificationPrefs,
} from "@/lib/notifications";
import { Button } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

interface Props {
  visible: boolean;
  onClose: () => void;
  tasks: ReminderTask[];
  onError: (message: string) => void;
  onInfo: (message: string) => void;
}

/** Opt-in sheet for deadline reminders: permission toggle, reminder intervals, and a test reminder. */
export function NotificationSettingsModal({ visible, onClose, tasks, onError, onInfo }: Props) {
  const { prefs } = useNotificationPrefs();
  const [busy, setBusy] = useState(false);
  const [blockedSettings, setBlockedSettings] = useState(false);

  const toggleEnabled = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (next) {
        const res = await requestConsentAndEnable(tasks);
        if (res.ok) {
          setBlockedSettings(false);
          onInfo("Deadline reminders enabled.");
        } else {
          setBlockedSettings(!res.canAskAgain);
          if (res.canAskAgain) onError("Notification permission was declined.");
        }
      } else {
        setBlockedSettings(false);
        await disableNotifications();
        onInfo("Deadline reminders turned off.");
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not update reminder settings.");
    } finally {
      setBusy(false);
    }
  };

  const toggleOffset = async (key: ReminderOffsetKey) => {
    if (busy || !prefs.enabled) return;
    const exists = prefs.offsets.includes(key);
    const next = exists ? prefs.offsets.filter((k) => k !== key) : [...prefs.offsets, key];
    if (next.length === 0) {
      onError("Pick at least one reminder time, or turn reminders off.");
      return;
    }
    setBusy(true);
    try {
      await setReminderOffsets(next, tasks);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not save reminder times.");
    } finally {
      setBusy(false);
    }
  };

  const changeTone = async (tone: NotificationTone) => {
    if (busy || !prefs.enabled || prefs.tone === tone) return;
    setBusy(true);
    try {
      await setNotificationTone(tone, tasks);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not update reminder tone.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await sendTestNotificationAsync();
      onInfo("Test reminder coming in 2 seconds.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not schedule test reminder.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close reminders" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>Deadline reminders</Text>
              <Text style={styles.sub}>Optional local notifications scheduled on this phone before tasks are due.</Text>
            </View>
            <Switch
              value={prefs.enabled}
              onValueChange={toggleEnabled}
              disabled={busy}
              trackColor={{ false: colors.elevated, true: "rgba(217,178,111,0.45)" }}
              thumbColor={prefs.enabled ? colors.accent : colors.text2}
              accessibilityLabel="Enable deadline reminders"
            />
          </View>

          {blockedSettings && (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                Notifications are blocked in Android settings. Allow notifications for Do-It to turn reminders on.
              </Text>
              <Button
                label="Open settings"
                variant="secondary"
                onPress={() => { Linking.openSettings().catch(() => {}); }}
              />
            </View>
          )}

          {prefs.enabled && (
            <View style={{ gap: space.sm }}>
              <Text style={styles.sectionLabel}>Notify me</Text>
              <View style={styles.chips}>
                {REMINDER_OFFSETS.map((o) => {
                  const active = prefs.offsets.includes(o.key);
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => toggleOffset(o.key)}
                      disabled={busy}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      style={({ pressed }) => [
                        styles.chip,
                        active && styles.chipActive,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Feather
                        name={active ? "check" : "circle"}
                        size={14}
                        color={active ? colors.accent : colors.text3}
                      />
                      <Text style={[styles.chipText, active && { color: colors.text }]}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Button
                label="Send test reminder"
                variant="secondary"
                onPress={sendTest}
                loading={busy}
                icon={<Feather name="bell" size={16} color={colors.text} />}
                style={{ marginTop: space.xs }}
              />

              <Text style={[styles.sectionLabel, { marginTop: space.sm }]}>Tone</Text>
              <View style={styles.chips}>
                {([
                  ["direct", "Direct"],
                  ["gentle", "Gentle (low-demand)"],
                ] as const).map(([key, label]) => {
                  const active = prefs.tone === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => changeTone(key)}
                      disabled={busy}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.85 }]}
                    >
                      <Feather name={active ? "check" : "circle"} size={14} color={active ? colors.accent : colors.text3} />
                      <Text style={[styles.chipText, active && { color: colors.text }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.toneHint}>
                {prefs.tone === "gentle"
                  ? "“Whenever you have 5 minutes: starting one tiny step is an option.”"
                  : "“Task is due in 1 hour · 2 steps left.”"}
              </Text>
            </View>
          )}

          <Button label="Done" onPress={onClose} style={{ marginTop: space.xs }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheet: {
    gap: space.lg,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
    paddingBottom: space.xxl + space.lg,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  title: { color: colors.text, fontSize: font.size.xl, fontWeight: "700" },
  sub: { color: colors.text2, fontSize: font.size.sm },
  sectionLabel: { color: colors.text2, fontSize: font.size.xs, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row", alignItems: "center", gap: space.xs + 2,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong,
    backgroundColor: colors.elevated, paddingHorizontal: space.md, paddingVertical: space.sm,
  },
  chipActive: { borderColor: "rgba(217,178,111,0.55)", backgroundColor: colors.accentSoft },
  chipText: { color: colors.text2, fontSize: font.size.sm, fontWeight: "500" },
  notice: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(224,138,120,0.35)",
    backgroundColor: colors.badSoft,
  },
  noticeText: { color: colors.text, fontSize: font.size.sm },
  toneHint: { color: colors.text3, fontSize: font.size.xs, fontStyle: "italic" },
});

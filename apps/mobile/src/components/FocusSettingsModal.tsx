import { Modal, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { isLiveWallpaperSupported } from "@/lib/live-wallpaper";
import { updateFocusPrefs, useFocusPrefs } from "@/lib/preferences";
import { Button } from "@/components/ui";
import { colors, font, radius, space } from "@/lib/theme";

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** ADHD-friendly comfort toggles: Calm mode, Shame-free rollover, and Hide countdown timers. */
export function FocusSettingsModal({ visible, onClose }: Props) {
  const { prefs } = useFocusPrefs();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close focus preferences" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={{ gap: 2 }}>
            <Text style={styles.title}>Calm & focus</Text>
            <Text style={styles.sub}>Keep the same Do-It look, tuned for low overwhelm.</Text>
          </View>

          <Row
            title="Calm / Low-Stimulation mode"
            desc="Pauses scene & wallpaper motion, mutes haptics, and stops ticking seconds."
            value={prefs.calmMode}
            onChange={(calmMode) => { void updateFocusPrefs({ calmMode }); }}
          />

          <Row
            title="Gentle overdue dates"
            desc="Shows a calm “Needs a new date” prompt instead of red overdue warnings."
            value={prefs.gentleOverdue}
            onChange={(gentleOverdue) => { void updateFocusPrefs({ gentleOverdue }); }}
          />

          <Row
            title="Hide countdown timers"
            desc="Hides live countdown numbers across tasks and the live wallpaper."
            value={prefs.hideTimer}
            onChange={(hideTimer) => { void updateFocusPrefs({ hideTimer }); }}
          />

          {isLiveWallpaperSupported() && (
            <View style={{ gap: space.sm }}>
              <View style={{ gap: 2 }}>
                <Text style={styles.rowTitle}>Live wallpaper screen</Text>
                <Text style={styles.rowDesc}>Choose whether the live task card shows everywhere or only when your phone is locked.</Text>
              </View>
              <View style={styles.scopeRow}>
                {([
                  { key: "lock", label: "Lock screen only" },
                  { key: "both", label: "Home & lock" },
                ] as const).map((opt) => {
                  const active = prefs.liveWallpaperScope === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => { void updateFocusPrefs({ liveWallpaperScope: opt.key }); }}
                      style={[styles.scopeChip, active && styles.scopeChipActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.scopeText, active && styles.scopeTextActive]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          <Button label="Done" onPress={onClose} style={{ marginTop: space.xs }} />
        </View>
      </View>
    </Modal>
  );
}

function Row({
  title,
  desc,
  value,
  onChange,
}: {
  title: string;
  desc: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDesc}>{desc}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.elevated, true: "rgba(217,178,111,0.45)" }}
        thumbColor={value ? colors.accent : colors.text2}
        accessibilityLabel={title}
      />
    </View>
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
  title: { color: colors.text, fontSize: font.size.xl, fontWeight: "700" },
  sub: { color: colors.text2, fontSize: font.size.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowTitle: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
  rowDesc: { color: colors.text2, fontSize: font.size.sm },
  scopeRow: { flexDirection: "row", gap: space.sm },
  scopeChip: {
    flex: 1,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.elevated,
    alignItems: "center",
  },
  scopeChipActive: {
    borderColor: colors.accent,
    backgroundColor: "rgba(217,178,111,0.12)",
  },
  scopeText: { color: colors.text2, fontSize: font.size.sm, fontWeight: "600" },
  scopeTextActive: { color: colors.accent },
});

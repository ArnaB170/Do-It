import { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { nextStepsPreview } from "@/lib/adhd-helpers";
import { updateFocusPrefs } from "@/lib/preferences";
import { SceneView, type SceneStep } from "@/components/SceneView";
import { Button, Card, Eyebrow, IconButton, ProgressBar } from "@/components/ui";
import { colors, font, space } from "@/lib/theme";

const SPRINT_SECONDS = 5 * 60;

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  themeId: string;
  deadline: { start: string; end: string };
  steps: SceneStep[];
  progress: number;
  calmMode: boolean;
  hideTimer: boolean;
  onToggleStep: (id: string, done: boolean) => void;
}

/** Single-task Focus Mode ("Now & Next") + optional 5-minute "Can't Start" micro-sprint. */
export function FocusSheet({
  visible,
  onClose,
  title,
  themeId,
  deadline,
  steps,
  progress,
  calmMode,
  hideTimer,
  onToggleStep,
}: Props) {
  const [secondsLeft, setSecondsLeft] = useState(SPRINT_SECONDS);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!visible) setRunning(false);
  }, [visible]);

  useEffect(() => {
    if (!visible || !running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (!calmMode) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [visible, running, calmMode]);

  const { current, next, remainingCount } = nextStepsPreview(steps);
  const sprintFraction = secondsLeft / SPRINT_SECONDS;
  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const completeCurrent = () => {
    if (!current) return;
    if (!calmMode) Haptics.selectionAsync().catch(() => {});
    onToggleStep(current.id, true);
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Eyebrow>Focus mode</Eyebrow>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          </View>
          <IconButton
            label={hideTimer ? "Show countdown timer" : "Hide countdown timer"}
            onPress={() => { void updateFocusPrefs({ hideTimer: !hideTimer }); }}
          >
            <Feather name={hideTimer ? "eye-off" : "eye"} size={18} color={colors.text2} />
          </IconButton>
          <Button label="Done" variant="ghost" onPress={onClose} style={{ minHeight: 40, paddingHorizontal: space.md }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <SceneView
            themeId={themeId}
            steps={steps}
            deadline={deadline}
            title={title}
            progress={progress}
            reducedMotion={calmMode}
          />

          <Card style={styles.nowCard}>
            <View style={styles.nowTop}>
              <Eyebrow>Now</Eyebrow>
              <Text style={styles.countText}>
                {remainingCount === 0 ? "All done" : `${remainingCount} ${remainingCount === 1 ? "step" : "steps"} left`}
              </Text>
            </View>

            {current ? (
              <>
                <Text style={styles.nowStep}>{current.label}</Text>
                <Button
                  label="Mark step done"
                  onPress={completeCurrent}
                  icon={<Feather name="check" size={18} color={colors.accentInk} />}
                />
                <View style={styles.nextRow}>
                  <Text style={styles.nextLabel}>Up next:</Text>
                  <Text style={styles.nextText} numberOfLines={1}>{next ? next.label : "Final step!"}</Text>
                </View>
              </>
            ) : (
              <View style={{ gap: space.md }}>
                <Text style={styles.nowStep}>Every step is finished.</Text>
                <Text style={styles.reassure}>Nice work — take a breath and wrap up when ready.</Text>
                <Button label="Back to task" variant="secondary" onPress={onClose} />
              </View>
            )}
          </Card>

          <Card style={{ gap: space.md }}>
            <View style={styles.nowTop}>
              <Eyebrow>Can’t start? 5-minute sprint</Eyebrow>
              {!hideTimer && (
                <Text style={styles.sprintTime}>{mins}:{secs}</Text>
              )}
            </View>

            <ProgressBar
              value={sprintFraction}
              height={8}
              tint={secondsLeft === 0 ? colors.good : colors.accent}
            />

            {secondsLeft === 0 ? (
              <View style={{ gap: space.md }}>
                <Text style={styles.sprintDone}>5 minutes done — nice work getting started!</Text>
                <View style={styles.sprintActions}>
                  <Button
                    label="Another 5 min"
                    onPress={() => { setSecondsLeft(SPRINT_SECONDS); setRunning(true); }}
                    style={{ flex: 1 }}
                  />
                  <Button label="Stop here" variant="secondary" onPress={onClose} />
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.reassure}>You have full permission to stop once the 5 minutes are up.</Text>
                <View style={styles.sprintActions}>
                  <Button
                    label={running ? "Pause" : secondsLeft < SPRINT_SECONDS ? "Resume" : "Start 5 min"}
                    variant={running ? "secondary" : "primary"}
                    onPress={() => setRunning((r) => !r)}
                    icon={<Feather name={running ? "pause" : "play"} size={16} color={running ? colors.text : colors.accentInk} />}
                    style={{ flex: 1 }}
                  />
                  {secondsLeft < SPRINT_SECONDS && (
                    <Button
                      label="Reset"
                      variant="ghost"
                      onPress={() => { setRunning(false); setSecondsLeft(SPRINT_SECONDS); }}
                    />
                  )}
                </View>
              </>
            )}
          </Card>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row", alignItems: "center", gap: space.sm,
    paddingHorizontal: space.xl, paddingVertical: space.md,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700", marginTop: 2 },
  scroll: { padding: space.xl, gap: space.lg, paddingBottom: space.xxl * 2 },
  nowCard: { gap: space.md, borderColor: "rgba(217,178,111,0.35)" },
  nowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  countText: { color: colors.text3, fontSize: font.size.xs, ...font.tabular },
  nowStep: { color: colors.text, fontSize: font.size.xl, fontWeight: "700", lineHeight: 28 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: space.xs + 2, paddingTop: space.xs },
  nextLabel: { color: colors.text3, fontSize: font.size.xs, fontWeight: "600" },
  nextText: { flex: 1, color: colors.text2, fontSize: font.size.sm },
  sprintTime: { color: colors.accent, fontSize: font.size.lg, fontWeight: "700", ...font.tabular },
  sprintDone: { color: colors.good, fontSize: font.size.md, fontWeight: "600" },
  reassure: { color: colors.text2, fontSize: font.size.sm },
  sprintActions: { flexDirection: "row", gap: space.sm, alignItems: "center" },
});

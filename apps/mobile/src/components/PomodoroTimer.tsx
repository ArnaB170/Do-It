import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { completePomodoroAndAdvance, getActivePomodoro, POMODORO_DEFAULTS, startPomodoro, type PomodoroSession, type Step } from "@do-it/data";
import { useToast } from "@/lib/toast";
import { supabase } from "@/lib/supabase";
import { Button, Card, Eyebrow } from "@/components/ui";
import { colors, font, space } from "@/lib/theme";

const FOCUS_SECONDS = POMODORO_DEFAULTS.focusMinutes * 60;

export function PomodoroTimer({ taskId, steps, onAdvanced }: { taskId: string; steps: Step[]; onAdvanced: (stepId: string | null) => void }) {
  const toast = useToast();
  const [session, setSession] = useState<PomodoroSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const autoFinished = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const nextStep = steps.find((step) => !step.done);

  const load = useCallback(async () => {
    try {
      setSession(await getActivePomodoro(supabase, taskId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the focus timer.");
    } finally {
      setLoading(false);
    }
  }, [taskId, toast]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  const remaining = session ? Math.max(0, Math.ceil((new Date(session.targetEndAt).getTime() - now) / 1000)) : FOCUS_SECONDS;
  const display = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;

  const start = async () => {
    setLoading(true);
    try {
      const startedAt = new Date();
      const targetEndAt = new Date(startedAt.getTime() + FOCUS_SECONDS * 1000);
      setSession(await startPomodoro(supabase, { taskId, startedAt, targetEndAt, durationSeconds: FOCUS_SECONDS, phase: "focus" }));
      setNow(Date.now());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start the focus session.");
    } finally {
      setLoading(false);
    }
  };

  const finish = useCallback(async () => {
    if (!session || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    try {
      const result = await completePomodoroAndAdvance(supabase, session.id);
      setSession(null);
      onAdvanced(result.completedStepId);
      toast.info(result.completedStepId ? "Focus session complete — next step is ready." : "Focus session complete.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not finish the focus session.");
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  }, [load, onAdvanced, session, toast]);

  useEffect(() => {
    if (!session || remaining > 0 || autoFinished.current === session.id) return;
    autoFinished.current = session.id;
    const timer = setTimeout(() => { void finish(); }, 0);
    return () => clearTimeout(timer);
  }, [finish, remaining, session]);

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 4 }}>
          <Eyebrow>Focus session</Eyebrow>
          <Text style={styles.hint}>{session ? `Working on: ${nextStep?.label ?? "this task"}` : "25 minutes · one step advances when you finish"}</Text>
        </View>
        <Text style={styles.time} accessibilityLiveRegion="none">{display}</Text>
      </View>
      {session && remaining === 0 ? (
        <Button label={finishing ? "Advancing your next step…" : "Retry finishing session"} onPress={() => void finish()} disabled={finishing} />
      ) : session ? (
        <Text style={styles.hint}>Your next step will advance automatically when the timer ends.</Text>
      ) : (
        <Button label={loading ? "Loading…" : nextStep ? "Start 25 minutes" : "All steps done"} onPress={() => void start()} disabled={loading || !nextStep} />
      )}
      {session && <Text style={styles.hint}>The timer is saved with an end time, so it stays accurate if you leave the app.</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  hint: { color: colors.text3, fontSize: font.size.xs, lineHeight: 18 },
  time: { color: colors.accent, fontSize: 28, fontWeight: "700", ...font.tabular },
});

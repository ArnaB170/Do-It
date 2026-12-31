"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { completePomodoroAndAdvance, getActivePomodoro, startPomodoro, POMODORO_DEFAULTS, type PomodoroSession, type Step } from "@do-it/data";
import { getBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/Toasts";
import ui from "@/app/ui.module.css";
import s from "./task.module.css";

const FOCUS_SECONDS = POMODORO_DEFAULTS.focusMinutes * 60;

export function Pomodoro({ taskId, steps, onAdvanced }: { taskId: string; steps: Step[]; onAdvanced: (stepId: string | null) => void }) {
  const client = useMemo(() => getBrowserClient(), []);
  const toast = useToast();
  const [session, setSession] = useState<PomodoroSession | null>(null);
  const [busy, setBusy] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const autoFinished = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const nextStep = steps.find((step) => !step.done);

  const load = useCallback(async () => {
    try {
      const active = await getActivePomodoro(client, taskId);
      setSession(active);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not load the focus timer.");
    } finally {
      setBusy(false);
    }
  }, [client, taskId, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  const remaining = session ? Math.max(0, Math.ceil((new Date(session.targetEndAt).getTime() - now) / 1000)) : FOCUS_SECONDS;
  const display = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;

  async function start() {
    setBusy(true);
    try {
      const startedAt = new Date();
      const targetEndAt = new Date(startedAt.getTime() + FOCUS_SECONDS * 1000);
      setSession(await startPomodoro(client, { taskId, startedAt, targetEndAt, durationSeconds: FOCUS_SECONDS, phase: "focus" }));
      setNow(Date.now());
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not start the focus session.");
    } finally {
      setBusy(false);
    }
  }

  const finish = useCallback(async () => {
    if (!session || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    try {
      const result = await completePomodoroAndAdvance(client, session.id);
      setSession(null);
      onAdvanced(result.completedStepId);
      toast(result.completedStepId ? "Focus session complete — next step is ready." : "Focus session complete.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not finish the focus session.");
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  }, [client, load, onAdvanced, session, toast]);

  useEffect(() => {
    if (!session || remaining > 0 || autoFinished.current === session.id) return;
    autoFinished.current = session.id;
    const timer = window.setTimeout(() => { void finish(); }, 0);
    return () => window.clearTimeout(timer);
  }, [finish, remaining, session]);

  return (
    <section className={`${ui.card} ${ui.cardPad} ${s.pomodoro}`} aria-label="Pomodoro focus session">
      <div className={s.pomodoroHeading}>
        <div>
          <h2 className={ui.h2}>Focus session</h2>
          <p className={ui.hint}>{session ? `Working on: ${nextStep?.label ?? "this task"}` : "A 25-minute focus block. Completing it advances one undone step."}</p>
        </div>
        <strong className={s.pomodoroTime} aria-live="off">{display}</strong>
      </div>
      {session && remaining === 0 ? (
        <button className={`${ui.btn} ${ui.primary}`} type="button" onClick={() => void finish()} disabled={finishing}>{finishing ? "Advancing your next step…" : "Retry finishing session"}</button>
      ) : session ? (
        <p className={ui.hint}>Your next step will advance automatically when the timer ends.</p>
      ) : (
        <button className={`${ui.btn} ${ui.primary}`} type="button" onClick={() => void start()} disabled={busy || !nextStep}>{busy ? "Loading…" : nextStep ? "Start 25 minutes" : "All steps done"}</button>
      )}
      {session && <p className={ui.hint}>Timer stays tied to its end time, so it remains accurate after a refresh.</p>}
    </section>
  );
}

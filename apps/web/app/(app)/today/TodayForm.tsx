"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setCurrentTask, updateTask, type BlockWithTasks, type UnfinishedTask, type TaskSummary } from "@do-it/data";
import type { PlanItem } from "@do-it/planner";
import { estimateMinutesOf, formatMinutes } from "@do-it/planner";
import { useToast } from "@/components/Toasts";
import { IconCheck, IconPlus } from "@/components/Icons";
import { getBrowserClient } from "@/lib/supabase/client";
import { blockUrgency } from "@do-it/scene-core";
import { THEME_META } from "@/lib/themes-meta";
import ui from "@/app/ui.module.css";
import s from "./today.module.css";
import { time12 } from "./format";

export interface TodayFormProps {
  blocks: BlockWithTasks[];
  carryOver: UnfinishedTask[];
  /** Weekly main-things already mapped to planner items (ordered). */
  weekly: PlanItem[];
  openTasks: TaskSummary[];
  needsDate: TaskSummary[];
}

interface Candidate {
  id: string;
  title: string;
  hint: string;
  estimateMinutes: number | null | undefined;
  stepCount: number;
}

export function TodayForm({ blocks, carryOver, weekly, openTasks, needsDate }: TodayFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [selected, setSelected] = useState<Set<string>>(() => new Set([...carryOver.map((t) => t.id), ...weekly.map((t) => t.id)]));
  const [blockCount, setBlockCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ plainText: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [currentByBlock, setCurrentByBlock] = useState(() => new Map(blocks.map((b) => [b.id, b.currentTaskId])));
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [carryDates, setCarryDates] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setCurrentByBlock(new Map(blocks.map((b) => [b.id, b.currentTaskId])));
  }, [blocks]);

  async function doThisNow(blockId: string, taskId: string) {
    setSavingTaskId(taskId);
    try {
      await setCurrentTask(getBrowserClient(), blockId, taskId);
      setCurrentByBlock((old) => new Map(old).set(blockId, taskId));
      toast("Set as the task to focus on now.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update the block.");
    } finally {
      setSavingTaskId(null);
    }
  }

  async function rescheduleCarryOver(task: UnfinishedTask, dateText: string) {
    const [year, month, day] = dateText.split("-").map(Number);
    const due = new Date(year, month - 1, day, 18, 0, 0, 0);
    setSavingTaskId(task.id);
    try {
      await updateTask(getBrowserClient(), task.id, { deadlineEnd: due });
      setSelected((current) => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
      toast(`Moved “${task.title}” to ${due.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}.`);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not reschedule the task.");
    } finally {
      setSavingTaskId(null);
    }
  }

  async function keepCarryOverToday(task: UnfinishedTask) {
    const todayAtEnd = new Date();
    todayAtEnd.setHours(23, 59, 59, 999);
    setSavingTaskId(task.id);
    try {
      await updateTask(getBrowserClient(), task.id, { deadlineEnd: todayAtEnd });
      toast(`Keeping “${task.title}” on today’s list.`);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not keep the task for today.");
    } finally {
      setSavingTaskId(null);
    }
  }

  async function setTbaDeadline(task: TaskSummary, dateText: string) {
    if (!dateText) return;
    const [year, month, day] = dateText.split("-").map(Number);
    const due = new Date(year, month - 1, day, 18, 0, 0, 0);
    setSavingTaskId(task.id);
    try {
      await updateTask(getBrowserClient(), task.id, { deadlineEnd: due, deadlineTbd: false });
      setSelected((current) => new Set(current).add(task.id));
      toast(`Added a date for “${task.title}”.`);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save the deadline.");
    } finally {
      setSavingTaskId(null);
    }
  }

  const candidates = useMemo<Candidate[]>(
    () => {
      const seen = new Set<string>();
      return [
        ...carryOver.map((t) => ({ id: t.id, title: t.title, hint: "carry-over · included in today", estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
         ...weekly.map((t) => ({ id: t.id, title: t.title, hint: t.deadlineTbd ? "weekly main thing · needs a date" : "weekly main thing", estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
        ...openTasks.map((t) => ({ id: t.id, title: t.title, hint: "open task", estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
      ].filter((task) => {
        if (seen.has(task.id)) return false;
        seen.add(task.id);
        return true;
      });
    },
    [carryOver, weekly, openTasks],
  );

  const toggle = (id: string) =>
    setSelected((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const totalMinutes = useMemo(
    () => candidates.filter((c) => selected.has(c.id)).reduce((sum, c) => sum + estimateMinutesOf(c), 0),
    [candidates, selected],
  );

  async function planDay(e: React.FormEvent) {
    e.preventDefault();
    if (selected.size === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskIds: [...selected], blockCount: blockCount ?? undefined }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not plan the day.");
      setPlan(body);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not plan the day.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.wrap}>
      {carryOver.length > 0 && (
        <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Carry-over tasks">
          <h2 className={ui.h2}>Still on your list</h2>
          <p className={s.hint}>Keep these in today&apos;s plan, or choose a day to move them to.</p>
          <ul className={s.surfaceList}>
            {carryOver.map((task) => (
              <li key={task.id} className={s.surfaceRow}>
                <div className={s.surfaceTask}>
                  <Link className={s.surfaceTitle} href={`/tasks/${task.id}`}>{task.title}</Link>
                  <span className={s.surfaceMeta}>From {task.fromDate ?? "an earlier day"} · {task.doneCount}/{task.stepCount} steps done</span>
                </div>
                <button type="button" className={s.keepToday} disabled={savingTaskId === task.id} onClick={() => void keepCarryOverToday(task)}>
                  {savingTaskId === task.id ? "Saving…" : "Keep for today"}
                </button>
                <label className={s.moveDate}>
                  <span className={s.srOnly}>Choose a new date for {task.title}</span>
                  <input type="date" min={toLocalDate(new Date(Date.now() + 86_400_000))} value={carryDates[task.id] ?? ""} disabled={savingTaskId === task.id} onChange={(event) => {
                    const value = event.currentTarget.value;
                    setCarryDates((dates) => ({ ...dates, [task.id]: value }));
                    if (value) void rescheduleCarryOver(task, value);
                  }} />
                  <span>{savingTaskId === task.id ? "Saving…" : "Move to another day"}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {needsDate.length > 0 && (
        <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Tasks that need a date">
          <h2 className={ui.h2}>Needs a date</h2>
          <p className={s.hint}>Pick a due date when you know it. These items stay out of the schedule until then.</p>
          <ul className={s.surfaceList}>
            {needsDate.map((task) => (
              <li key={task.id} className={s.surfaceRow}>
                <div className={s.surfaceTask}>
                  <Link className={s.surfaceTitle} href={`/tasks/${task.id}`}>{task.title}</Link>
                  <span className={s.surfaceMeta}>{task.doneCount}/{task.stepCount} steps done</span>
                </div>
                <label className={s.moveDate}>
                  <span className={s.srOnly}>Set a deadline for {task.title}</span>
                  <input type="date" min={toLocalDate(new Date())} value={carryDates[`tbd:${task.id}`] ?? ""} disabled={savingTaskId === task.id} onChange={(event) => {
                    const value = event.currentTarget.value;
                    setCarryDates((dates) => ({ ...dates, [`tbd:${task.id}`]: value }));
                    void setTbaDeadline(task, value);
                  }} />
                  <span>{savingTaskId === task.id ? "Saving…" : "Choose a date"}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
      {blocks.length > 0 && (
        <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Today's blocks">
          <h2 className={ui.h2}>Today's blocks</h2>
          <ol className={s.blockList}>
            {blocks.map((b) => (
              <li key={b.id} className={`${s.blockCard} ${s[`urgency_${blockUrgency(new Date(b.startAt), new Date(b.endAt), now).kind}`]}`} style={{ "--theme-glow": themeGlow(b.tasks[0]?.themeId) } as React.CSSProperties}>
                <div className={s.blockHead}>
                  <span className={`${ui.num} ${s.blockTime}`}>{time12(b.startAt)}–{time12(b.endAt)}</span>
                  <span className={s.urgencyBadge} data-urgency={blockUrgency(new Date(b.startAt), new Date(b.endAt), now).kind}>{blockUrgency(new Date(b.startAt), new Date(b.endAt), now).label}</span>
                </div>
                {b.tasks.length ? (
                  <ul className={s.miniTasks}>
                    {b.tasks.map((task) => {
                      const current = currentByBlock.get(b.id) === task.id;
                      return <li key={task.id} className={s.miniTask} data-current={current}>
                        <Link className={s.miniTaskTitle} href={`/tasks/${task.id}`}>
                          <span>{task.title}</span><small>{task.doneCount}/{task.stepCount} steps · {Math.round(task.progress * 100)}%</small>
                        </Link>
                        {current ? <span className={s.doingNow}>Doing now</span> : !task.completedAt && <button type="button" className={s.doNowButton} disabled={savingTaskId === task.id} onClick={() => void doThisNow(b.id, task.id)}>{savingTaskId === task.id ? "Saving…" : "Do this now"}</button>}
                      </li>;
                    })}
                  </ul>
                ) : <p className={s.noMiniTasks}>No tasks assigned to this block yet.</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Plan assistant">
        <h2 className={ui.h2}>Jarvis plan</h2>
        <p className={ui.hint}>Pick what today is about. Leave the thinking to Jarvis — it sizes the blocks against your deadlines and keeps the day human.</p>

        <form onSubmit={planDay}>
          <fieldset className={s.fieldset}>
            <legend className={ui.label}>Everything on the table</legend>
            {candidates.length === 0 && <p className={ui.muted}>Nothing to plan yet — create a task first.</p>}
            {candidates.length > 0 && (
              <ul className={s.pickList}>
                {candidates.map((c) => {
                  const on = selected.has(c.id);
                  return (
                    <li key={c.id}>
                      <label className={s.pick} data-on={on}>
                        <span className={ui.check}>
                          <input type="checkbox" checked={on} onChange={() => toggle(c.id)} />
                          <span className={ui.box}><IconCheck /></span>
                        </span>
                        <span className={s.pickText}>
                          <span className={s.pickTitle}>{c.title}</span>
                          <span className={s.pickHint}>{c.hint}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>

          <fieldset className={s.fieldset}>
            <legend className={ui.label}>Blocks</legend>
            <div className={s.chips}>
              <button type="button" className={s.chip} data-active={blockCount === null} onClick={() => setBlockCount(null)}>You pick</button>
              {[2, 3, 4, 5, 6].map((n) => (
                <button key={n} type="button" className={s.chip} data-active={blockCount === n} onClick={() => setBlockCount(n)}>{n}</button>
              ))}
            </div>
            <p className={ui.hint}>Estimated load: <span className={ui.num}>{formatMinutes(totalMinutes)}</span></p>
          </fieldset>

          <button type="submit" className={`${ui.btn} ${ui.primary} ${ui.lg}`} disabled={busy || selected.size === 0}>
            <IconPlus /> {busy ? "Thinking…" : "Plan my day"}
          </button>
        </form>
      </section>

      {plan && (
        <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Plain-text plan">
          <h2 className={ui.h2}>Your plan</h2>
          <pre className={s.planText}>{plan.plainText}</pre>
        </section>
      )}
    </div>
  );
}

function themeGlow(themeId?: string): string {
  const color = themeId ? THEME_META[themeId]?.colors[1] : undefined;
  return color ? `${color}30` : "rgba(217, 178, 111, 0.14)";
}

function toLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

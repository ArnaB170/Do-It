"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Block, UnfinishedTask, TaskSummary } from "@do-it/data";
import type { PlanItem } from "@do-it/planner";
import { estimateMinutesOf, formatMinutes } from "@do-it/planner";
import { useToast } from "@/components/Toasts";
import { IconCheck, IconPlus } from "@/components/Icons";
import ui from "@/app/ui.module.css";
import s from "./today.module.css";
import { time12 } from "./format";

export interface TodayFormProps {
  blocks: Block[];
  carryOver: UnfinishedTask[];
  /** Weekly main-things already mapped to planner items (ordered). */
  weekly: PlanItem[];
  openTasks: TaskSummary[];
}

interface Candidate {
  id: string;
  title: string;
  hint: string;
  estimateMinutes: number | null | undefined;
  stepCount: number;
}

export function TodayForm({ blocks, carryOver, weekly, openTasks }: TodayFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [selected, setSelected] = useState<Set<string>>(() => new Set([...carryOver.map((t) => t.id), ...weekly.map((t) => t.id)]));
  const [blockCount, setBlockCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ plainText: string } | null>(null);

  const candidates = useMemo<Candidate[]>(
    () => [
      ...carryOver.map((t) => ({ id: t.id, title: t.title, hint: `carried from ${t.fromDate ?? "earlier"}`, estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
      ...weekly.map((t) => ({ id: t.id, title: t.title, hint: "weekly main thing", estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
      ...openTasks.map((t) => ({ id: t.id, title: t.title, hint: "open task", estimateMinutes: t.estimateMinutes, stepCount: t.stepCount })),
    ],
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
      {blocks.length > 0 && (
        <section className={`${ui.card} ${ui.cardPad} ${s.card}`} aria-label="Today's blocks">
          <h2 className={ui.h2}>Today's blocks</h2>
          <ol className={s.blockList}>
            {blocks.map((b) => (
              <li key={b.id} className={s.blockRow}>
                <span className={`${ui.num} ${s.blockTime}`}>{time12(b.startAt)}–{time12(b.endAt)}</span>
                {b.currentTaskId && <span className={s.now}>Doing now</span>}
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
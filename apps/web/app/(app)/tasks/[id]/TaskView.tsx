"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteTask, updateTask, LIMITS, type Task } from "@do-it/data";
import { derive } from "@do-it/scene-core";
import { ProgressScene } from "@/lib/scene-renderer";
import { getBrowserClient } from "@/lib/supabase/client";
import { THEME_META, themeConfig } from "@/lib/themes-meta";
import { LocalTime } from "@/components/LocalTime";
import { ThemeSwatch } from "@/components/ThemeSwatch";
import { useToast } from "@/components/Toasts";
import { IconBack, IconCheck, IconDown, IconPlus, IconTrash, IconUp, IconX } from "@/components/Icons";
import ui from "@/app/ui.module.css";
import { useSteps } from "./useSteps";
import { Pomodoro } from "./Pomodoro";
import s from "./task.module.css";

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Signed percentage without a "−0%". */
const signedPct = (x: number) => { const r = Math.round(x * 100); return r === 0 ? "0%" : `${r > 0 ? "+" : "−"}${Math.abs(r)}%`; };

export function TaskView({ initial }: { initial: Task }) {
  const router = useRouter();
  const toast = useToast();
  const client = useMemo(() => getBrowserClient(), []);
  const { steps, toggle, syncDone, rename, add, remove, move } = useSteps(client, initial.id, initial.steps, toast);
  const [title, setTitle] = useState(initial.title);
  const savedTitle = useRef(initial.title);
  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  // The real clock drives the time-reactive layers; tick every 30 s.
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  const deadline = useMemo(() => ({ start: new Date(initial.deadlineStart), end: new Date(initial.deadlineEnd) }), [initial.deadlineStart, initial.deadlineEnd]);
  const sceneSteps = useMemo(() => steps.map((x) => ({ id: x.id, label: x.label, done: x.done, weight: x.weight })), [steps]);
  const d = now ? derive(sceneSteps, deadline, now) : null;
  const doneCount = steps.filter((x) => x.done).length;
  const paceLabel = !d ? "" : d.finale ? "Complete" : d.timeUsed >= 1 ? "Past the deadline" : d.pace < -0.2 ? "Falling behind" : d.pace < -0.05 ? "Slightly behind" : d.pace > 0.05 ? "Ahead" : "On track";

  async function saveTitle() {
    const next = title.trim();
    if (!next) { setTitle(savedTitle.current); return; }
    if (next === savedTitle.current) return;
    const before = savedTitle.current;
    savedTitle.current = next;
    setTitle(next);
    try { await updateTask(client, initial.id, { title: next }); }
    catch (e) { savedTitle.current = before; setTitle(before); toast(e instanceof Error ? e.message : "Could not rename the task."); }
  }

  async function onDelete() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeleting(true);
    try { await deleteTask(client, initial.id); router.push("/tasks"); router.refresh(); }
    catch (e) { setDeleting(false); setConfirmDelete(false); toast(e instanceof Error ? e.message : "Could not delete the task."); }
  }

  const onAddKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && draft.trim()) { e.preventDefault(); add(draft); setDraft(""); }
  };

  return (
    <main className={ui.main}>
      <Link href="/tasks" className={s.back}><IconBack /> All tasks</Link>
      <div className={s.head}>
        <div className={s.headText}>
          <input
            className={s.titleInput}
            value={title}
            maxLength={LIMITS.title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setTitle(savedTitle.current); (e.target as HTMLInputElement).blur(); } }}
            aria-label="Task title"
          />
          <div className={s.meta}>
            <span className={s.metaItem}><ThemeSwatch id={initial.themeId} size={14} /> {THEME_META[initial.themeId]?.name ?? initial.themeId}</span>
            <span className={s.metaItem}>Due <LocalTime iso={initial.deadlineEnd} relative /></span>
          </div>
        </div>
        <button className={`${ui.btn} ${confirmDelete ? ui.danger : ui.ghost}`} onClick={onDelete} disabled={deleting} aria-live="polite">
          <IconTrash /> {deleting ? "Deleting…" : confirmDelete ? "Click again to delete" : "Delete"}
        </button>
      </div>

      <div className={s.grid}>
        <section className={s.stage} aria-label="Progress scene">
          <Pomodoro taskId={initial.id} steps={steps} onAdvanced={(stepId) => { if (stepId) syncDone(stepId); }} />
          <div className={ui.sceneFrame}>
            {now ? (
              <ProgressScene config={themeConfig(initial.themeId)} title={title} steps={sceneSteps} deadline={deadline} now={now} className={ui.scene} />
            ) : (
              <div className={s.scenePlaceholder} />
            )}
          </div>
          <dl className={s.stats}>
            <div><dt>Progress</dt><dd className={ui.num}>{d ? pct(d.progress) : "—"}</dd></div>
            <div><dt>Time used</dt><dd className={ui.num}>{d ? pct(d.timeUsed) : "—"}</dd></div>
            <div>
              <dt>Pace</dt>
              <dd className={ui.num} data-tone={!d ? undefined : d.finale ? "good" : d.pace < -0.2 ? "bad" : d.pace < -0.05 ? "warn" : "good"}>
                {d ? signedPct(d.pace) : "—"}<span className={s.paceLabel}>{paceLabel}</span>
              </dd>
            </div>
          </dl>
        </section>

        <aside className={`${ui.card} ${ui.cardPad}`}>
          <div className={s.listHead}>
            <h2 className={ui.h2}>Steps</h2>
            <span className={`${ui.faint} ${ui.num}`}>{doneCount}/{steps.length}</span>
          </div>
          {steps.length === 0 ? (
            <p className={s.empty}>No steps yet. Add the first one below.</p>
          ) : (
            <ul className={ui.steps}>
              {steps.map((st, i) => (
                <li key={st.id} className={ui.stepRow} data-done={st.done} data-pending={!!st.pending}>
                  <label className={ui.check}>
                    <input type="checkbox" checked={st.done} disabled={st.pending} onChange={(e) => toggle(st.id, e.target.checked)} aria-label={`Mark "${st.label}" ${st.done ? "not done" : "done"}`} />
                    <span className={ui.box} aria-hidden="true"><IconCheck /></span>
                  </label>
                  <StepLabel label={st.label} disabled={st.pending} onCommit={(l) => rename(st.id, l)} />
                  <div className={ui.rowTools}>
                    <button className={ui.iconBtn} onClick={() => move(st.id, -1)} disabled={i === 0 || st.pending} aria-label={`Move "${st.label}" up`}><IconUp /></button>
                    <button className={ui.iconBtn} onClick={() => move(st.id, 1)} disabled={i === steps.length - 1 || st.pending} aria-label={`Move "${st.label}" down`}><IconDown /></button>
                    <button className={ui.iconBtn} onClick={() => remove(st.id)} disabled={st.pending} aria-label={`Delete "${st.label}"`}><IconX /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className={s.addRow}>
            <input className={ui.input} value={draft} maxLength={LIMITS.label} placeholder="Add a step" onChange={(e) => setDraft(e.target.value)} onKeyDown={onAddKey} aria-label="New step name" />
            <button className={ui.btn} onClick={() => { add(draft); setDraft(""); }} disabled={!draft.trim()}><IconPlus /> Add</button>
          </div>
          <p className={ui.hint} style={{ margin: "12px 0 0" }}>Hover or tap an element in the scene to see its step.</p>
        </aside>
      </div>
    </main>
  );
}

/** Rename in place; saves on blur or Enter, Escape cancels. */
function StepLabel({ label, disabled, onCommit }: { label: string; disabled?: boolean; onCommit: (l: string) => void }) {
  const [value, setValue] = useState(label);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setValue(label); }, [label, editing]);
  return (
    <input
      className={ui.stepInput}
      value={value}
      disabled={disabled}
      maxLength={LIMITS.label}
      onFocus={() => setEditing(true)}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => { setEditing(false); if (value.trim() && value !== label) onCommit(value); else setValue(label); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setValue(label); setEditing(false); requestAnimationFrame(() => (e.target as HTMLInputElement).blur()); } }}
      aria-label="Step name"
    />
  );
}

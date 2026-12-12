"use client";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { createTask, validateNewTask, LIMITS, type ThemeId } from "@do-it/data";
import { ProgressScene } from "@/lib/scene-renderer";
import { getBrowserClient } from "@/lib/supabase/client";
import { THEME_OPTIONS, themeConfig } from "@/lib/themes-meta";
import { ThemeSwatch } from "@/components/ThemeSwatch";
import { useToast } from "@/components/Toasts";
import { IconDown, IconPlus, IconUp, IconX } from "@/components/Icons";
import ui from "@/app/ui.module.css";
import s from "./new.module.css";

type Draft = { key: number; label: string };
let seq = 0;
const pad = (n: number) => String(n).padStart(2, "0");
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function preset(kind: "tonight" | "tomorrow" | "3d" | "week"): Date {
  const d = new Date();
  if (kind === "tonight") d.setHours(23, 59, 0, 0);
  else {
    d.setDate(d.getDate() + (kind === "tomorrow" ? 1 : kind === "3d" ? 3 : 7));
    d.setHours(18, 0, 0, 0);
  }
  return d;
}

export function NewTaskForm() {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:00");
  const [themeId, setThemeId] = useState<ThemeId>("bonsai");
  const [steps, setSteps] = useState<Draft[]>([]);
  const [draft, setDraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  // Dates depend on the viewer's clock/time zone: set them after mount.
  useEffect(() => {
    const d = preset("week");
    setDate(toDateInput(d));
    setTime(toTimeInput(d));
    setNow(new Date());
  }, []);

  const deadline = useMemo(() => (date && time ? new Date(`${date}T${time}`) : null), [date, time]);
  const input = { title, deadlineEnd: deadline ?? new Date(NaN), themeId, steps: [...steps.map((x) => ({ label: x.label })), ...(draft.trim() ? [{ label: draft }] : [])] };

  const addSteps = (labels: string[]) => {
    const clean = labels.map((l) => l.trim().slice(0, LIMITS.label)).filter(Boolean);
    if (!clean.length) return;
    setSteps((list) => [...list, ...clean.map((label) => ({ key: ++seq, label }))].slice(0, LIMITS.steps));
    setErrors((e) => ({ ...e, steps: "" }));
  };
  const onAddKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); addSteps([draft]); setDraft(""); }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (text.includes("\n")) { e.preventDefault(); addSteps(text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""))); }
  };
  const move = (i: number, dir: -1 | 1) => setSteps((list) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return list;
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateNewTask(input);
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.querySelector<HTMLElement>(`[data-field="${Object.keys(errs)[0]}"]`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const id = await createTask(getBrowserClient(), input);
      router.push(`/tasks/${id}`);
      router.refresh();
    } catch (err) {
      setSaving(false);
      toast(err instanceof Error ? err.message : "Could not create the task.");
    }
  }

  const previewSteps = (input.steps.length ? input.steps : [{ label: "First step" }, { label: "Second step" }, { label: "Third step" }]).map((x, i) => ({ id: `p${i}`, label: x.label, done: false }));
  const previewDeadline = useMemo(() => {
    const start = now ?? new Date(0);
    const end = deadline && now && deadline > now ? deadline : new Date(start.getTime() + 7 * 864e5);
    return { start, end };
  }, [now, deadline]);

  return (
    <form className={s.grid} onSubmit={submit} noValidate>
      <div className={s.col}>
        <section className={`${ui.card} ${ui.cardPad} ${s.section}`}>
          <label className={ui.field}>
            <span className={ui.label}>Title</span>
            <input data-field="title" className={ui.input} value={title} maxLength={LIMITS.title} placeholder="Launch the portfolio" onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((x) => ({ ...x, title: "" })); }} aria-invalid={!!errors.title} />
            {errors.title && <span className={ui.error}>{errors.title}</span>}
          </label>

          <div className={ui.field}>
            <span className={ui.label} id="deadline-label">Deadline</span>
            <div className={s.dateRow} role="group" aria-labelledby="deadline-label">
              <input data-field="deadlineEnd" className={ui.input} type="date" value={date} onChange={(e) => { setDate(e.target.value); setErrors((x) => ({ ...x, deadlineEnd: "" })); }} aria-label="Deadline date" aria-invalid={!!errors.deadlineEnd} />
              <input className={ui.input} type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Deadline time" />
            </div>
            <div className={s.chips}>
              {([["tonight", "Tonight"], ["tomorrow", "Tomorrow"], ["3d", "In 3 days"], ["week", "In a week"]] as const).map(([k, label]) => (
                <button key={k} type="button" className={s.chip} onClick={() => { const d = preset(k); setDate(toDateInput(d)); setTime(toTimeInput(d)); setErrors((x) => ({ ...x, deadlineEnd: "" })); }}>{label}</button>
              ))}
            </div>
            {errors.deadlineEnd && <span className={ui.error}>{errors.deadlineEnd}</span>}
          </div>
        </section>

        <section className={`${ui.card} ${ui.cardPad} ${s.section}`}>
          <div className={s.sectionHead}>
            <h2 className={ui.h2}>Steps</h2>
            <span className={`${ui.faint} ${ui.num}`} style={{ fontSize: 13 }}>{steps.length}</span>
          </div>
          {steps.length > 0 && (
            <ol className={ui.steps}>
              {steps.map((st, i) => (
                <li key={st.key} className={ui.stepRow}>
                  <span className={ui.stepIndex}>{i + 1}</span>
                  <input className={ui.stepInput} value={st.label} maxLength={LIMITS.label} aria-label={`Step ${i + 1}`} onChange={(e) => setSteps((l) => l.map((x) => (x.key === st.key ? { ...x, label: e.target.value } : x)))} />
                  <div className={ui.rowTools}>
                    <button type="button" className={ui.iconBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move "${st.label}" up`}><IconUp /></button>
                    <button type="button" className={ui.iconBtn} onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label={`Move "${st.label}" down`}><IconDown /></button>
                    <button type="button" className={ui.iconBtn} onClick={() => setSteps((l) => l.filter((x) => x.key !== st.key))} aria-label={`Remove "${st.label}"`}><IconX /></button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <div className={s.addRow}>
            <input
              ref={addRef}
              data-field="steps"
              className={ui.input}
              value={draft}
              maxLength={LIMITS.label}
              placeholder={steps.length ? "Add another step" : "First step, then press Enter"}
              onChange={(e) => { setDraft(e.target.value); if (errors.steps) setErrors((x) => ({ ...x, steps: "" })); }}
              onKeyDown={onAddKey}
              onPaste={onPaste}
              aria-label="New step"
              aria-invalid={!!errors.steps}
            />
            <button type="button" className={ui.btn} onClick={() => { addSteps([draft]); setDraft(""); addRef.current?.focus(); }} disabled={!draft.trim()}><IconPlus /> Add</button>
          </div>
          <span className={ui.hint}>Tip: paste a list to add several steps at once.</span>
          {errors.steps && <span className={ui.error}>{errors.steps}</span>}
        </section>
      </div>

      <div className={s.col}>
        <section className={`${ui.card} ${ui.cardPad} ${s.section}`}>
          <h2 className={ui.h2} id="theme-label">Scene</h2>
          <div className={s.themes} role="radiogroup" aria-labelledby="theme-label">
            {THEME_OPTIONS.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={themeId === t.id} className={s.theme} data-active={themeId === t.id} onClick={() => setThemeId(t.id)}>
                <ThemeSwatch id={t.id} size={28} />
                <span className={s.themeText}>
                  <span className={s.themeName}>{t.name}</span>
                  <span className={s.themeBlurb}>{t.blurb}</span>
                </span>
              </button>
            ))}
          </div>
          <div className={ui.sceneFrame}>
            {now && <ProgressScene config={themeConfig(themeId)} title={title.trim() || undefined} steps={previewSteps} deadline={previewDeadline} now={now} className={ui.scene} label={`${themeId} preview`} />}
          </div>
        </section>
        <div className={s.submitRow}>
          <button type="button" className={`${ui.btn} ${ui.ghost}`} onClick={() => router.push("/tasks")}>Cancel</button>
          <button type="submit" className={`${ui.btn} ${ui.primary} ${ui.lg}`} disabled={saving}>{saving ? "Creating…" : "Start task"}</button>
        </div>
      </div>
    </form>
  );
}

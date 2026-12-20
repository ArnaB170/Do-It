"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { derive, type Step, type ValidationResult } from "@do-it/scene-core";
import { themes } from "@do-it/themes";
import { ProgressScene } from "@/lib/scene-renderer";
import s from "./demo.module.css";

const THEMES = [
  { id: "bonsai", name: "Bonsai", config: themes.bonsai },
  { id: "skyline", name: "Night Skyline", config: themes["night-skyline"] },
  { id: "potion", name: "Potion Jar", config: themes["potion-jar"] },
  { id: "constellation", name: "Constellation", config: themes.constellation },
  { id: "naruto-pain", name: "Naruto vs Pain", config: themes["naruto-pain"] },
  { id: "zoro-workout", name: "Zoro's Workout", config: themes["zoro-workout"] },
  { id: "shadow-monarch", name: "Shadow Monarch", config: themes["shadow-monarch"] },
  { id: "lofi-desk", name: "Lo-Fi Cat Desk", config: themes["lofi-desk"] },
] as const;
type ThemeId = (typeof THEMES)[number]["id"];

// Fixed dates keep server and client renders identical.
const DEADLINE = { start: new Date("2026-12-10T09:00:00"), end: new Date("2026-12-17T18:00:00") };

const INITIAL_STEPS: Step[] = [
  { id: "a1", label: "Outline the pages", done: true },
  { id: "a2", label: "Write the hero copy", done: true },
  { id: "a3", label: "Design the project cards", done: false },
  { id: "a4", label: "Build the contact form", done: false },
  { id: "a5", label: "Test on a phone", done: false },
  { id: "a6", label: "Deploy to Vercel", done: false },
];

let idSeq = 100;
const newId = () => `s${++idSeq}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmtDate = (d: Date) => d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Demo() {
  const [themeId, setThemeId] = useState<ThemeId>("bonsai");
  const [edited, setEdited] = useState<Partial<Record<ThemeId, unknown>>>({});
  const [steps, setSteps] = useState<Step[]>(INITIAL_STEPS);
  const [title, setTitle] = useState("Launch the portfolio");
  const [t, setT] = useState(0.38);
  const [width, setWidth] = useState<"fluid" | "320">("fluid");
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  const theme = THEMES.find((x) => x.id === themeId)!;
  const config = edited[themeId] ?? theme.config;
  const now = useMemo(() => new Date(DEADLINE.start.getTime() + t * (DEADLINE.end.getTime() - DEADLINE.start.getTime())), [t]);
  const d = useMemo(() => derive(steps, DEADLINE, now), [steps, now]);

  const paceLabel = d.total === 0 ? "No steps yet" : d.finale ? "Complete" : d.pace < -0.2 ? "Falling behind" : d.pace < -0.05 ? "Slightly behind" : d.pace > 0.05 ? "Ahead" : "On track";

  return (
    <main className={s.page}>
      <header className={s.header}>
        <div>
          <h1 className={s.title}>Progress scenes</h1>
          <p className={s.subtitle}>Every scene is a JSON config rendered by one shared engine.</p>
        </div>
        <div className={s.segment} role="radiogroup" aria-label="Theme">
          {THEMES.map((x) => (
            <button key={x.id} role="radio" aria-checked={themeId === x.id} className={s.segBtn} data-active={themeId === x.id} onClick={() => setThemeId(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
      </header>

      <div className={s.grid}>
        <section className={s.stage} aria-label="Scene preview">
          <div className={s.sceneFrame} data-width={width}>
            <ProgressScene config={config} title={title} steps={steps} deadline={DEADLINE} now={now} onValidation={setValidation} className={s.scene} />
          </div>

          <div className={s.stageBar}>
            <dl className={s.stats}>
              <div><dt>Progress</dt><dd>{pct(d.progress)}</dd></div>
              <div><dt>Time used</dt><dd>{pct(d.timeUsed)}</dd></div>
              <div><dt>Pace</dt><dd data-tone={d.pace < -0.2 ? "bad" : d.pace < -0.05 ? "warn" : "good"}>{d.pace >= 0 ? "+" : "−"}{pct(Math.abs(d.pace))}<span className={s.paceLabel}>{paceLabel}</span></dd></div>
            </dl>
            <div className={s.segment} role="radiogroup" aria-label="Preview width">
              <button role="radio" aria-checked={width === "fluid"} className={s.segBtn} data-active={width === "fluid"} onClick={() => setWidth("fluid")}>Fluid</button>
              <button role="radio" aria-checked={width === "320"} className={s.segBtn} data-active={width === "320"} onClick={() => setWidth("320")}>320px</button>
            </div>
          </div>

          <div className={s.timeCard}>
            <div className={s.timeHead}>
              <label htmlFor="time" className={s.label}>Simulated time</label>
              <span className={s.timeNow}>{fmtDate(now)}</span>
            </div>
            <input id="time" className={s.range} type="range" min={0} max={1000} value={Math.round(t * 1000)} onChange={(e) => setT(+e.target.value / 1000)} style={{ ["--p" as string]: `${t * 100}%` }} aria-valuetext={`${pct(t)} of the time until the deadline has passed`} />
            <div className={s.timeEnds}><span>Start · {fmtDate(DEADLINE.start)}</span><span>Deadline · {fmtDate(DEADLINE.end)}</span></div>
          </div>
        </section>

        <aside className={s.side}>
          <StepEditor steps={steps} setSteps={setSteps} title={title} setTitle={setTitle} />
        </aside>
      </div>

      <JsonPanel
        key={themeId}
        name={theme.name}
        config={config}
        isEdited={edited[themeId] !== undefined}
        validation={validation}
        onApply={(c) => setEdited((e) => ({ ...e, [themeId]: c }))}
        onRevert={() => setEdited((e) => { const n = { ...e }; delete n[themeId]; return n; })}
      />
    </main>
  );
}

/* ------------------------------------------------------------------ */

function StepEditor({ steps, setSteps, title, setTitle }: { steps: Step[]; setSteps: (fn: (s: Step[]) => Step[]) => void; title: string; setTitle: (t: string) => void }) {
  const [draft, setDraft] = useState("");
  const done = steps.filter((x) => x.done).length;
  const add = () => {
    const label = draft.trim();
    if (!label) return;
    setSteps((s) => [...s, { id: newId(), label, done: false }]);
    setDraft("");
  };
  const update = (id: string, patch: Partial<Step>) => setSteps((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <div className={s.card}>
      <label className={s.titleField}>
        <span className={s.fieldLabel}>Task</span>
        <input className={s.addInput} value={title} placeholder="Untitled task" maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className={s.cardHead}>
        <h2 className={s.h2}>Steps</h2>
        <span className={s.count}>{done}/{steps.length}</span>
      </div>

      {steps.length === 0 ? (
        <p className={s.empty}>No steps. Add one below and the scene will make room for it.</p>
      ) : (
        <ul className={s.steps}>
          {steps.map((step) => (
            <li key={step.id} className={s.stepRow} data-done={step.done}>
              <label className={s.check}>
                <input type="checkbox" checked={step.done} onChange={(e) => update(step.id, { done: e.target.checked })} aria-label={`Mark "${step.label}" ${step.done ? "not done" : "done"}`} />
                <span className={s.box} aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
              </label>
              <input className={s.stepInput} value={step.label} onChange={(e) => update(step.id, { label: e.target.value })} aria-label="Step name" />
              <button className={s.iconBtn} onClick={() => setSteps((s) => s.filter((x) => x.id !== step.id))} aria-label={`Remove "${step.label}"`}>
                <svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={s.addRow}>
        <input className={s.addInput} value={draft} placeholder="Add a step" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e: KeyboardEvent) => e.key === "Enter" && add()} aria-label="New step name" maxLength={80} />
        <button className={s.btn} onClick={add} disabled={!draft.trim()}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          Add
        </button>
      </div>

      <div className={s.actions}>
        <button className={`${s.btn} ${s.primary}`} onClick={() => setSteps((s) => s.map((x) => ({ ...x, done: true })))} disabled={steps.length === 0 || done === steps.length}>Complete all</button>
        <button className={s.btn} onClick={() => setSteps((s) => s.map((x) => ({ ...x, done: false })))} disabled={done === 0}>Reset</button>
      </div>
      <p className={s.hint}>Hover, tap or tab to a branch, building, level mark or star to see its step.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function JsonPanel({ name, config, isEdited, validation, onApply, onRevert }: { name: string; config: unknown; isEdited: boolean; validation: ValidationResult | null; onApply: (c: unknown) => void; onRevert: () => void }) {
  const pretty = useMemo(() => JSON.stringify(config, null, 2), [config]);
  const [text, setText] = useState(pretty);
  const [parseError, setParseError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { setText(pretty); setParseError(null); }, [pretty]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const dirty = text !== pretty;
  const apply = useCallback(() => {
    try { onApply(JSON.parse(text)); setParseError(null); }
    catch (e) { setParseError((e as Error).message); }
  }, [text, onApply]);

  const issues = validation?.issues ?? [];
  const lines = pretty.split("\n").length;

  return (
    <section className={s.json} aria-label="Theme config">
      <div className={s.jsonHead}>
        <button className={s.disclosure} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" data-open={open}><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className={s.h2}>Live config</span>
          <span className={s.mono}>{name.toLowerCase().replace(/\s+/g, "-")}.json · {lines} lines</span>
        </button>
        <div className={s.jsonStatus}>
          {validation?.usedFallback ? <span className={s.badge} data-tone="bad">Fallback theme</span> : issues.length ? <span className={s.badge} data-tone="warn">{issues.length} issue{issues.length > 1 ? "s" : ""}</span> : <span className={s.badge} data-tone="good">Valid</span>}
          {isEdited && <span className={s.badge}>Edited</span>}
        </div>
      </div>

      {open && (
        <div className={s.jsonBody}>
          {(issues.length > 0 || parseError) && (
            <ul className={s.issues}>
              {parseError && <li>JSON: {parseError}</li>}
              {issues.slice(0, 8).map((i, k) => <li key={k}>{i}</li>)}
            </ul>
          )}
          <textarea className={s.code} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="Theme JSON" />
          <div className={s.jsonActions}>
            <button className={`${s.btn} ${s.primary}`} onClick={apply} disabled={!dirty}>Apply</button>
            <button className={s.btn} onClick={() => setText(pretty)} disabled={!dirty}>Discard edits</button>
            {isEdited && <button className={s.btn} onClick={onRevert}>Restore original</button>}
            <button
              className={s.btn}
              onClick={() => {
                navigator.clipboard?.writeText(text).then(() => {
                  setCopied(true);
                  clearTimeout(timer.current);
                  timer.current = setTimeout(() => setCopied(false), 1400);
                });
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

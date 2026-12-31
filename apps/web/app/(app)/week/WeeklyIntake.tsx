"use client";

import { useMemo, useState, type FormEvent } from "react";
import { createTask, updateTask, type TaskSummary } from "@do-it/data";
import { createWeeklyIntakeParser, type WeeklyMainThing } from "@do-it/planner";
import { useRouter } from "next/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/Toasts";
import ui from "@/app/ui.module.css";
import s from "./week.module.css";

interface DraftItem {
  key: number;
  title: string;
  dueDate: string;
  deadlineTbd: boolean;
  estimateMinutes: string;
  existingId?: string;
}

let nextKey = 0;

const inputDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.getFullYear() >= 2099) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export function WeeklyIntake({ weekStart, initialItems, openTasks }: { weekStart: string; initialItems: TaskSummary[]; openTasks: TaskSummary[] }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState<DraftItem[]>(() => initialItems.map((task) => ({
    key: ++nextKey,
    title: task.title,
    dueDate: inputDate(task.deadlineEnd),
    deadlineTbd: task.deadlineTbd,
    estimateMinutes: task.estimateMinutes ? String(task.estimateMinutes) : "",
    existingId: task.id,
  })));
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedItems, setSavedItems] = useState<DraftItem[] | null>(null);
  const initialIds = useMemo(() => new Set(initialItems.map((task) => task.id)), [initialItems]);
  const existingIds = useMemo(() => new Set(items.map((item) => item.existingId).filter((id): id is string => !!id)), [items]);
  const parser = useMemo(() => createWeeklyIntakeParser(), []);
  const weekEnd = useMemo(() => {
    const date = new Date(`${weekStart}T12:00:00`);
    date.setDate(date.getDate() + 6);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }, [weekStart]);

  const addItem = () => setItems((current) => [...current, {
    key: ++nextKey, title: "", dueDate: "", deadlineTbd: false, estimateMinutes: "",
  }].slice(0, 20));

  const updateItem = (key: number, patch: Partial<DraftItem>) => setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));

  async function saveWeek(event: FormEvent) {
    event.preventDefault();
    setSaveError(null);
    const parsedItems = parser.parseWeekly({
      weekStart,
      mainThings: items.map((item): WeeklyMainThing => ({
        title: item.title,
        due: item.dueDate || undefined,
        deadlineTbd: item.deadlineTbd,
        estimateMinutes: item.estimateMinutes ? Number(item.estimateMinutes) : null,
      })),
    });
    if (parsedItems.items.some((item) => !item.deadlineTbd && !item.due)) {
      setSaveError("Choose a due date, or mark the item as date not known yet.");
      return;
    }
    setSaving(true);
    try {
      const client = getBrowserClient();
      const savedIds = new Set<string>();
      const currentItemById = new Map<string, DraftItem>();
      const submittedDrafts = items.filter((draft) => draft.title.trim());
      for (const [index, item] of parsedItems.items.entries()) {
        const source = submittedDrafts[index];
        if (!source) continue;
        const date = item.deadlineTbd ? new Date(Date.UTC(2099, 11, 31)) : new Date(`${item.due}T12:00:00`);
        const estimate = item.estimateMinutes && Number.isFinite(item.estimateMinutes) ? Math.round(item.estimateMinutes) : null;
        if (source.existingId) {
          await updateTask(client, source.existingId, { title: item.title, deadlineEnd: date, deadlineTbd: !!item.deadlineTbd, isWeeklyMain: true, estimateMinutes: estimate });
          savedIds.add(source.existingId);
          currentItemById.set(source.existingId, source);
        } else {
          const id = await createTask(client, {
            title: item.title,
            deadlineEnd: date,
            deadlineTbd: !!item.deadlineTbd,
            isWeeklyMain: true,
            estimateMinutes: estimate,
            themeId: "bonsai",
            steps: [{ label: "Work on it" }],
          });
          savedIds.add(id);
          currentItemById.set(id, source);
        }
      }
      // Items removed from this week's list remain tasks, but stop being weekly priorities.
      for (const id of initialIds) {
        if (!savedIds.has(id)) {
          await updateTask(client, id, { isWeeklyMain: false });
        }
      }
      setSummary(parsedItems.summary);
      setSaveError(null);
      setSavedItems([...currentItemById.values()]);
      toast("This week’s main things are saved.");
      router.refresh();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save this week’s priorities.");
    } finally {
      setSaving(false);
    }
  }

  const suggestions = openTasks.filter((task) => {
    if (task.isWeeklyMain || task.deadlineTbd || existingIds.has(task.id)) return false;
    const due = inputDate(task.deadlineEnd);
    return due >= weekStart && due <= weekEnd;
  }).slice(0, 8);
  const addExisting = (task: TaskSummary) => {
    if (items.length >= 20) return;
    if (items.some((item) => item.existingId === task.id)) return;
    setItems((current) => [...current, {
      key: ++nextKey, title: task.title, dueDate: inputDate(task.deadlineEnd), deadlineTbd: false,
      estimateMinutes: task.estimateMinutes ? String(task.estimateMinutes) : "", existingId: task.id,
    }].slice(0, 20));
  };

  return (
    <div className={s.layout}>
      <form className={`${ui.card} ${ui.cardPad} ${s.form}`} onSubmit={saveWeek}>
        <div className={s.intro}>
          <h2 className={ui.h2}>What matters this week?</h2>
         <p className={ui.hint}>Add a few outcomes and their due dates, or mark a date as not known yet. You can change this list whenever you need.</p>
        </div>

        {items.length === 0 ? <p className={ui.muted}>No main things yet. Add one below to start your weekly plan.</p> : (
          <ol className={s.itemList}>
            {items.map((item, index) => (
              <li key={item.key} className={s.item}>
                <span className={s.itemIndex}>{index + 1}</span>
                <div className={s.itemFields}>
                  <label className={ui.field}>
                    <span className={s.srOnly}>Main thing {index + 1}</span>
                    <input className={ui.input} maxLength={120} placeholder="e.g. Submit the project proposal" value={item.title} onChange={(event) => updateItem(item.key, { title: event.target.value })} aria-label={`Main thing ${index + 1}`} />
                  </label>
                  {!item.deadlineTbd && <label className={s.dateField}>
                    <span className={s.fieldLabel}>Due by</span>
                    <input className={ui.input} type="date" min={weekStart} max={weekEnd} value={item.dueDate} onChange={(event) => updateItem(item.key, { dueDate: event.target.value })} aria-label={`Due date for main thing ${index + 1}`} />
                  </label>}
                  <label className={s.estimateField}>
                    <span className={s.fieldLabel}>Effort (min)</span>
                    <input className={ui.input} type="number" min={1} max={10000} step={5} placeholder="Auto" value={item.estimateMinutes} onChange={(event) => updateItem(item.key, { estimateMinutes: event.target.value })} aria-label={`Estimated minutes for main thing ${index + 1}`} />
                  </label>
                  <label className={s.checkOption}>
                    <input type="checkbox" checked={item.deadlineTbd} onChange={(event) => updateItem(item.key, { deadlineTbd: event.target.checked, dueDate: event.target.checked ? "" : item.dueDate })} />
                    <span>Date not known yet</span>
                  </label>
                </div>
                <button className={s.removeButton} type="button" onClick={() => setItems((current) => current.filter((x) => x.key !== item.key))} aria-label={`Remove main thing ${item.title || index + 1}`}>×</button>
              </li>
            ))}
          </ol>
        )}

        <div className={s.formActions}>
          <button className={ui.btn} type="button" onClick={addItem} disabled={items.length >= 20}>Add a main thing</button>
          <button className={`${ui.btn} ${ui.primary} ${ui.lg}`} type="submit" disabled={saving}>{saving ? "Saving…" : "Save this week"}</button>
        </div>
        {summary && <p className={s.summary} role="status">{summary}</p>}
        {saveError && <p className={s.saveError} role="alert">{saveError}</p>}
      </form>

      <aside className={`${ui.card} ${ui.cardPad} ${s.aside}`}>
        <h2 className={ui.h2}>Pull from open tasks</h2>
        <p className={ui.hint}>Add existing tasks without retyping them.</p>
        {suggestions.length ? (
          <ul className={s.suggestions}>
            {suggestions.map((task) => (
              <li key={task.id} className={s.suggestion}>
                <span className={s.suggestionTitle}>{task.title}</span>
                <button type="button" className={s.addButton} onClick={() => addExisting(task)} disabled={items.length >= 20 || items.some((item) => item.existingId === task.id)}>
                  {items.some((item) => item.existingId === task.id) ? "Added" : "Add"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className={s.empty}>No unassigned open tasks to pull in.</p>}
        {summary && savedItems && <ul className={s.summaryList} aria-label="Saved weekly priorities">
          {savedItems.map((item) => <li key={item.key}>
            <span>{item.title}</span>
            <small>{item.deadlineTbd ? "Date not known yet" : item.dueDate}</small>
          </li>)}
        </ul>}
      </aside>
    </div>
  );
}

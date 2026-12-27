/** Domain types, input validation and pure helpers (no I/O). */
import type { Tables } from "./database.types";

export const THEME_IDS = ["bonsai", "night-skyline", "potion-jar", "constellation", "naruto-pain", "zoro-workout", "shadow-monarch", "lofi-desk"] as const;
export type BuiltInThemeId = (typeof THEME_IDS)[number];
export type ThemeId = BuiltInThemeId | (string & {});

const THEME_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const remoteThemeIds = new Set<string>();

/** Registers theme ids fetched from /api/themes so installed apps can save new web-deployed themes immediately. */
export function registerRemoteThemeIds(ids: readonly string[]): void {
  for (const id of ids) {
    if (typeof id === "string" && THEME_SLUG_RE.test(id)) remoteThemeIds.add(id);
  }
}

export const isThemeId = (v: unknown): v is ThemeId =>
  typeof v === "string" &&
  ((THEME_IDS as readonly string[]).includes(v) || remoteThemeIds.has(v));

export const LIMITS = { title: 120, label: 200, steps: 100, weightMax: 100 } as const;

export interface Step {
  id: string;
  taskId: string;
  label: string;
  position: number;
  weight: number;
  done: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface TaskBase {
  id: string;
  userId: string;
  title: string;
  /** ISO timestamps. */
  deadlineStart: string;
  deadlineEnd: string;
  /** True when no deadline is known yet; the app nags daily until one is set. */
  deadlineTbd: boolean;
  /** True for weekly main-things items (headline items produced by weekly intake). */
  isWeeklyMain: boolean;
  /** Optional user-provided effort hint in minutes; planner falls back to steps × 15. */
  estimateMinutes: number | null;
  themeId: ThemeId;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface Task extends TaskBase {
  /** Ordered by position. */
  steps: Step[];
}

export interface TaskSummary extends TaskBase {
  stepCount: number;
  doneCount: number;
  /** 0–1, weighted by step weight. */
  progress: number;
}

export interface Profile {
  id: string;
  displayName: string | null;
  createdAt: string;
}

export interface NewStep {
  label: string;
  weight?: number;
}

export interface NewTask {
  title: string;
  /** Defaults to now. */
  deadlineStart?: string | Date;
  deadlineEnd: string | Date;
  /** Set when the deadline is not known yet; the app nags daily until one is set. */
  deadlineTbd?: boolean;
  /** True for weekly main-things items. */
  isWeeklyMain?: boolean;
  /** Optional effort hint; the planner falls back to steps × 15. */
  estimateMinutes?: number | null;
  themeId: ThemeId;
  steps: NewStep[];
}

export interface TaskPatch {
  title?: string;
  deadlineStart?: string | Date;
  deadlineEnd?: string | Date;
  deadlineTbd?: boolean;
  isWeeklyMain?: boolean;
  estimateMinutes?: number | null;
  themeId?: ThemeId;
}

export interface StepPatch {
  label?: string;
  weight?: number;
}

/* ---------------------------------------------------------------- */
/* Blocks                                                            */
/* ---------------------------------------------------------------- */

export interface NewBlock {
  /** Local calendar date, "YYYY-MM-DD". */
  date: string;
  startAt: string | Date;
  endAt: string | Date;
  orderIndex?: number;
  /** Mini-task ids to attach in order. */
  taskIds?: string[];
}

export interface BlockPatch {
  date?: string;
  startAt?: string | Date;
  endAt?: string | Date;
  orderIndex?: number;
}

export interface Block {
  id: string;
  userId: string;
  /** Local calendar date, "YYYY-MM-DD". */
  date: string;
  startAt: string;
  endAt: string;
  orderIndex: number;
  currentTaskId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlockTask {
  taskId: string;
  orderIndex: number;
}

export interface BlockWithTasks extends Block {
  /** Ordered by order_index. */
  tasks: TaskSummary[];
}

/** Enriched row returned by getUnfinishedFromPreviousDays. */
export interface UnfinishedTask extends TaskSummary {
  /** The block (or date context) it last belonged to, if known. */
  fromDate: string | null;
  fromBlockId: string | null;
  blockStartAt: string | null;
}

/* ---------------------------------------------------------------- */
/* Pomodoro                                                          */
/* ---------------------------------------------------------------- */

export const POMODORO_PHASES = ["focus", "break"] as const;
export type PomodoroPhase = (typeof POMODORO_PHASES)[number];
export const POMODORO_DEFAULTS = { focusMinutes: 25, breakMinutes: 5 } as const;

export interface NewPomodoro {
  taskId?: string | null;
  blockId?: string | null;
  targetEndAt: string | Date;
  durationSeconds: number;
  phase?: PomodoroPhase;
  startedAt?: string | Date;
}

export interface PomodoroSession {
  id: string;
  userId: string;
  taskId: string | null;
  blockId: string | null;
  startedAt: string;
  targetEndAt: string;
  completedAt: string | null;
  durationSeconds: number;
  phase: PomodoroPhase;
  createdAt: string;
  updatedAt: string;
}

/* ---------------------------------------------------------------- */

export class DataError extends Error {
  constructor(message: string, readonly code?: string, readonly cause?: unknown) {
    super(message);
    this.name = "DataError";
  }
}

const iso = (d: string | Date) => (typeof d === "string" ? new Date(d) : d);

/** Field → message. Empty object means valid. Shared by forms and createTask. */
export function validateNewTask(input: NewTask, now: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title?.trim() ?? "";
  if (!title) errors.title = "Give the task a title.";
  else if (title.length > LIMITS.title) errors.title = `Keep the title under ${LIMITS.title} characters.`;
  if (!isThemeId(input.themeId)) errors.themeId = "Pick a theme.";
  const start = input.deadlineStart ? iso(input.deadlineStart) : now;
  const end = input.deadlineEnd ? iso(input.deadlineEnd) : new Date(NaN);
  // deadline_tbd: no date picked yet — the app stores a far-future placeholder and
  // nags until a real one is set, so a missing/invalid date is not a validation error.
  if (input.deadlineTbd) {
    /* TBD tasks skip the deadline check (deadlineEnd may be empty). */
  } else if (!input.deadlineEnd || Number.isNaN(end.getTime())) errors.deadlineEnd = "Pick a deadline.";
  else if (Number.isNaN(start.getTime())) errors.deadlineStart = "Invalid start date.";
  else if (end.getTime() <= start.getTime()) errors.deadlineEnd = "The deadline must be in the future.";
  if (input.estimateMinutes !== undefined && input.estimateMinutes !== null && !(input.estimateMinutes >= 1)) {
    errors.estimateMinutes = "Estimates must be at least 1 minute.";
  }
  const steps = (input.steps ?? []).filter((s) => s.label.trim());
  if (steps.length === 0) errors.steps = "Add at least one step.";
  else if (steps.length > LIMITS.steps) errors.steps = `A task can have at most ${LIMITS.steps} steps.`;
  else if (steps.some((s) => s.label.trim().length > LIMITS.label)) errors.steps = `Keep each step under ${LIMITS.label} characters.`;
  else if (steps.some((s) => s.weight !== undefined && !(s.weight > 0 && s.weight <= LIMITS.weightMax))) errors.steps = "Step weights must be between 0 and 100.";
  return errors;
}

export function checkLabel(label: string): string {
  const l = label.trim();
  if (!l) throw new DataError("A step needs a name.", "invalid_input");
  if (l.length > LIMITS.label) throw new DataError(`Keep each step under ${LIMITS.label} characters.`, "invalid_input");
  return l;
}

/** Weighted progress 0–1 (weight defaults to 1), the same rule the scene engine uses. */
export function progressOf(steps: Pick<Step, "done" | "weight">[]): number {
  let total = 0, done = 0;
  for (const s of steps) {
    const w = s.weight > 0 ? s.weight : 1;
    total += w;
    if (s.done) done += w;
  }
  return total > 0 ? done / total : 0;
}

/* ---------------------------------------------------------------- */
/* Row mappers                                                       */
/* ---------------------------------------------------------------- */

export function toStep(r: Tables<"steps">): Step {
  return {
    id: r.id,
    taskId: r.task_id,
    label: r.label,
    position: r.position,
    weight: Number(r.weight),
    done: r.done,
    completedAt: r.completed_at,
    createdAt: r.created_at,
  };
}

export function toTaskBase(r: Tables<"tasks">): TaskBase {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.title,
    deadlineStart: r.deadline_start,
    deadlineEnd: r.deadline_end,
    deadlineTbd: r.deadline_tbd,
    isWeeklyMain: r.is_weekly_main,
    estimateMinutes: r.estimate_minutes,
    themeId: isThemeId(r.theme_id) ? r.theme_id : "bonsai",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at,
  };
}

export function toTask(r: Tables<"tasks"> & { steps: Tables<"steps">[] | null }): Task {
  const steps = (r.steps ?? []).map(toStep).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  return { ...toTaskBase(r), steps };
}

export function toTaskSummary(r: Tables<"tasks"> & { steps: Pick<Tables<"steps">, "done" | "weight">[] | null }): TaskSummary {
  const steps = (r.steps ?? []).map((s) => ({ done: s.done, weight: Number(s.weight) }));
  return { ...toTaskBase(r), stepCount: steps.length, doneCount: steps.filter((s) => s.done).length, progress: progressOf(steps) };
}

export function toProfile(r: Tables<"profiles">): Profile {
  return { id: r.id, displayName: r.display_name, createdAt: r.created_at };
}

export const toISO = (d: string | Date) => iso(d).toISOString();

/* ---------------------------------------------------------------- */
/* Block + pomodoro helpers and mappers                              */
/* ---------------------------------------------------------------- */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function checkDate(date: string): string {
  const d = date.trim();
  if (!DATE_RE.test(d)) throw new DataError("Pick a date.", "invalid_input");
  const parsed = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new DataError("Pick a date.", "invalid_input");
  return d;
}

/** Validates a block's times and returns { startAt, endAt } as ISO strings. */
export function checkBlockTimes(startAt: string | Date, endAt: string | Date): { startAt: string; endAt: string } {
  const start = iso(startAt);
  const end = iso(endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new DataError("Pick block times.", "invalid_input");
  if (!(end.getTime() > start.getTime())) throw new DataError("A block must end after it starts.", "invalid_input");
  return { startAt: start.toISOString(), endAt: end.toISOString() };
}

export function toBlock(r: Tables<"blocks">): Block {
  return {
    id: r.id,
    userId: r.user_id,
    date: r.date,
    startAt: r.start_at,
    endAt: r.end_at,
    orderIndex: r.order_index,
    currentTaskId: r.current_task_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function toBlockWithTasks(r: Tables<"blocks"> & { block_tasks: Array<Tables<"block_tasks"> & { tasks: Tables<"tasks"> & { steps: Pick<Tables<"steps">, "done" | "weight">[] | null } }> | null }): BlockWithTasks {
  const tasks = (r.block_tasks ?? [])
    .sort((a, b) => a.order_index - b.order_index)
    .map((bt) => toTaskSummary(bt.tasks));
  return { ...toBlock(r), tasks };
}

export function toPomodoroSession(r: Tables<"pomodoro_sessions">): PomodoroSession {
  return {
    id: r.id,
    userId: r.user_id,
    taskId: r.task_id,
    blockId: r.block_id,
    startedAt: r.started_at,
    targetEndAt: r.target_end_at,
    completedAt: r.completed_at,
    durationSeconds: r.duration_seconds,
    phase: r.phase === "break" ? "break" : "focus",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

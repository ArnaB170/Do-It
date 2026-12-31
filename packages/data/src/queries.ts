/**
 * Task and step data access. Every function takes the Supabase client as its first argument, so
 * the same code runs with a browser client, a server client (Next.js) or a React Native client.
 * Row Level Security in the database limits every call to the signed-in user's own rows.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "./database.types";
import {
  DataError,
  LIMITS,
  POMODORO_PHASES,
  checkBlockTimes,
  checkDate,
  checkLabel,
  toBlock,
  toBlockWithTasks,
  toISO,
  toPomodoroSession,
  toProfile,
  toStep,
  toTask,
  toTaskBase,
  toTaskSummary,
  validateNewTask,
  type Block,
  type BlockPatch,
  type BlockWithTasks,
  type NewBlock,
  type NewPomodoro,
  type NewTask,
  type PomodoroPhase,
  type PomodoroSession,
  type Profile,
  type Step,
  type StepPatch,
  type Task,
  type TaskBase,
  type TaskPatch,
  type TaskSummary,
  type UnfinishedTask,
} from "./model";

export type DoItClient = SupabaseClient<Database>;

function fail(action: string, error: PostgrestError | null | { message: string; code?: string }): never {
  const code = error && "code" in error ? error.code : undefined;
  // Postgres raise_exception (P0001) carries a message meant for people; others get a generic one.
  const friendly = code === "P0001" && error?.message ? error.message : `Could not ${action}. Please try again.`;
  throw new DataError(friendly, code, error);
}

/* ---------------------------------------------------------------- */
/* Tasks                                                             */
/* ---------------------------------------------------------------- */

/** All of the signed-in user's tasks with progress, soonest deadline first. */
export async function getTasks(client: DoItClient): Promise<TaskSummary[]> {
  const { data, error } = await client.from("tasks").select("*, steps(done, weight)").order("deadline_end", { ascending: true });
  if (error) fail("load your tasks", error);
  return (data ?? []).map(toTaskSummary);
}

/** One task with its steps in order, or null if it does not exist (or is not yours). */
export async function getTask(client: DoItClient, id: string): Promise<Task | null> {
  const { data, error } = await client.from("tasks").select("*, steps(*)").eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // not a uuid
    fail("load this task", error);
  }
  return data ? toTask(data) : null;
}

/** Creates the task and all its steps in one transaction. Returns the new task id. */
export async function createTask(client: DoItClient, input: NewTask): Promise<string> {
  const errors = validateNewTask(input);
  const first = Object.values(errors)[0];
  if (first) throw new DataError(first, "invalid_input");
  const steps = input.steps.filter((s) => s.label.trim()).map((s) => ({ label: s.label.trim(), weight: s.weight ?? 1 }));
  const { data, error } = await client.rpc("create_task_with_steps", {
    p_title: input.title.trim(),
    p_deadline_start: toISO(input.deadlineStart ?? new Date()),
    p_deadline_end: toISO(input.deadlineEnd ?? new Date(Date.UTC(2099, 11, 31))),
    p_theme_id: input.themeId,
    p_steps: steps,
    p_deadline_tbd: input.deadlineTbd ?? false,
    p_is_weekly_main: input.isWeeklyMain ?? false,
    p_estimate_minutes: input.estimateMinutes ?? null,
  });
  if (error || !data) fail("create the task", error);
  return data;
}

export async function updateTask(client: DoItClient, id: string, patch: TaskPatch): Promise<TaskBase> {
  const row: Database["public"]["Tables"]["tasks"]["Update"] = {};
  if (patch.title !== undefined) {
    const t = patch.title.trim();
    if (!t || t.length > LIMITS.title) throw new DataError(`Titles need 1–${LIMITS.title} characters.`, "invalid_input");
    row.title = t;
  }
  if (patch.deadlineStart !== undefined) row.deadline_start = toISO(patch.deadlineStart);
  if (patch.deadlineEnd !== undefined) row.deadline_end = toISO(patch.deadlineEnd);
  if (patch.deadlineTbd !== undefined) row.deadline_tbd = patch.deadlineTbd;
  if (patch.isWeeklyMain !== undefined) row.is_weekly_main = patch.isWeeklyMain;
  if (patch.estimateMinutes !== undefined) {
    if (patch.estimateMinutes !== null && !(patch.estimateMinutes >= 1)) throw new DataError("Estimates must be at least 1 minute.", "invalid_input");
    row.estimate_minutes = patch.estimateMinutes;
  }
  if (patch.themeId !== undefined) row.theme_id = patch.themeId;
  const { data, error } = await client.from("tasks").update(row).eq("id", id).select().single();
  if (error) fail("save the task", error);
  return toTaskBase(data);
}

export async function deleteTask(client: DoItClient, id: string): Promise<void> {
  const { error } = await client.from("tasks").delete().eq("id", id);
  if (error) fail("delete the task", error);
}

/* ---------------------------------------------------------------- */
/* Steps                                                             */
/* ---------------------------------------------------------------- */

/** Adds a step at the end (or at `position`). */
export async function addStep(client: DoItClient, taskId: string, step: { label: string; weight?: number; position?: number }): Promise<Step> {
  const label = checkLabel(step.label);
  let position = step.position;
  if (position === undefined) {
    const { data, error } = await client.from("steps").select("position").eq("task_id", taskId).order("position", { ascending: false }).limit(1);
    if (error) fail("add the step", error);
    position = data && data.length ? data[0].position + 1 : 0;
  }
  const { data, error } = await client
    .from("steps")
    .insert({ task_id: taskId, label, weight: step.weight ?? 1, position })
    .select()
    .single();
  if (error) fail("add the step", error);
  return toStep(data);
}

export async function updateStep(client: DoItClient, id: string, patch: StepPatch): Promise<Step> {
  const row: Database["public"]["Tables"]["steps"]["Update"] = {};
  if (patch.label !== undefined) row.label = checkLabel(patch.label);
  if (patch.weight !== undefined) {
    if (!(patch.weight > 0 && patch.weight <= LIMITS.weightMax)) throw new DataError("Step weights must be between 0 and 100.", "invalid_input");
    row.weight = patch.weight;
  }
  const { data, error } = await client.from("steps").update(row).eq("id", id).select().single();
  if (error) fail("save the step", error);
  return toStep(data);
}

/** Sets a step's done state (completed_at is stamped by the database). */
export async function toggleStep(client: DoItClient, id: string, done: boolean): Promise<Step> {
  const { data, error } = await client.from("steps").update({ done }).eq("id", id).select().single();
  if (error) fail(done ? "complete the step" : "reopen the step", error);
  return toStep(data);
}

/** Stores a new order: `orderedIds[i]` gets position i. */
export async function reorderSteps(client: DoItClient, taskId: string, orderedIds: string[]): Promise<void> {
  const { error } = await client.rpc("reorder_steps", { p_task_id: taskId, p_step_ids: orderedIds });
  if (error) fail("reorder the steps", error);
}

export async function deleteStep(client: DoItClient, id: string): Promise<void> {
  const { error } = await client.from("steps").delete().eq("id", id);
  if (error) fail("delete the step", error);
}

/* ---------------------------------------------------------------- */
/* Profile                                                           */
/* ---------------------------------------------------------------- */

export async function getProfile(client: DoItClient, userId: string): Promise<Profile | null> {
  const { data, error } = await client.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) fail("load your profile", error);
  return data ? toProfile(data) : null;
}

export async function updateProfile(client: DoItClient, userId: string, patch: { displayName: string | null }): Promise<Profile> {
  const name = patch.displayName?.trim() || null;
  if (name && name.length > 80) throw new DataError("Keep your name under 80 characters.", "invalid_input");
  const { data, error } = await client.from("profiles").update({ display_name: name }).eq("id", userId).select().single();
  if (error) fail("save your profile", error);
  return toProfile(data);
}

/* ---------------------------------------------------------------- */
/* Blocks (Jarvis daily plan)                                        */
/* ---------------------------------------------------------------- */

/** All of the user's blocks for one local calendar date (e.g. "2026-12-28"), in order. */
export async function getBlocksForDate(client: DoItClient, date: string): Promise<Block[]> {
  const { data, error } = await client.from("blocks").select("*").eq("date", date).order("order_index", { ascending: true });
  if (error) fail("load your blocks", error);
  return (data ?? []).map(toBlock);
}

/** All blocks for a local calendar date, with their ordered mini-tasks and progress. */
export async function getBlocksWithTasksForDate(client: DoItClient, date: string): Promise<BlockWithTasks[]> {
  const { data, error } = await client
    .from("blocks")
    .select("*, block_tasks(*, tasks(*, steps(done, weight)))")
    .eq("date", checkDate(date))
    .order("order_index", { ascending: true });
  if (error) fail("load your blocks", error);
  return (data ?? []).map(toBlockWithTasks);
}

/** One block with its mini-tasks (ordered), or null if it is not yours. */
export async function getBlockWithTasks(client: DoItClient, blockId: string): Promise<BlockWithTasks | null> {
  const { data, error } = await client
    .from("blocks")
    .select("*, block_tasks(*, tasks(*, steps(done, weight)))")
    .eq("id", blockId)
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // not a uuid
    fail("load this block", error);
  }
  return data ? toBlockWithTasks(data) : null;
}

/** Creates a block (optionally with mini-tasks) in one transaction. Returns the new block id. */
export async function createBlock(client: DoItClient, input: NewBlock): Promise<string> {
  const date = checkDate(input.date);
  const { startAt, endAt } = checkBlockTimes(input.startAt, input.endAt);
  const { data, error } = await client.rpc("create_block_with_tasks", {
    p_date: date,
    p_start_at: startAt,
    p_end_at: endAt,
    p_order_index: input.orderIndex ?? 0,
    p_task_ids: input.taskIds ?? [],
  });
  if (error || !data) fail("create the block", error);
  return data;
}

export async function updateBlock(client: DoItClient, id: string, patch: BlockPatch): Promise<Block> {
  const row: Database["public"]["Tables"]["blocks"]["Update"] = {};
  if (patch.date !== undefined) row.date = checkDate(patch.date);
  if (patch.startAt !== undefined || patch.endAt !== undefined) {
    const { data: current, error: loadError } = await client.from("blocks").select("start_at, end_at").eq("id", id).maybeSingle();
    if (loadError) fail("load the block", loadError);
    if (!current) throw new DataError("Block not found.", "not_found");
    const { startAt, endAt } = checkBlockTimes(patch.startAt ?? current.start_at, patch.endAt ?? current.end_at);
    row.start_at = startAt;
    row.end_at = endAt;
  }
  if (patch.orderIndex !== undefined) row.order_index = patch.orderIndex;
  const { data, error } = await client.from("blocks").update(row).eq("id", id).select().single();
  if (error) fail("save the block", error);
  return toBlock(data);
}

/** Highlights a mini-task as "Do this now"; null clears it. */
export async function setCurrentTask(client: DoItClient, blockId: string, taskId: string | null): Promise<void> {
  const { error } = await client.rpc("set_block_current_task", { p_block_id: blockId, p_task_id: taskId ?? null });
  if (error) fail("set the current task", error);
}

/** Attaches an existing task to a block at the end (RLS + DB guard the ownership). */
export async function addTaskToBlock(client: DoItClient, blockId: string, taskId: string): Promise<void> {
  const { data, error } = await client.from("block_tasks").select("order_index").eq("block_id", blockId).order("order_index", { ascending: false }).limit(1);
  if (error) fail("add the task to the block", error);
  const orderIndex = data && data.length ? data[0].order_index + 1 : 0;
  const insert = await client.from("block_tasks").insert({ block_id: blockId, task_id: taskId, order_index: orderIndex });
  if (insert.error) fail("add the task to the block", insert.error);
}

export async function removeTaskFromBlock(client: DoItClient, blockId: string, taskId: string): Promise<void> {
  const { error } = await client.from("block_tasks").delete().eq("block_id", blockId).eq("task_id", taskId);
  if (error) fail("remove the task from the block", error);
}

/** Stores a new order for the block's mini-tasks. */
export async function reorderBlockTasks(client: DoItClient, blockId: string, orderedTaskIds: string[]): Promise<void> {
  const { error } = await client.rpc("reorder_block_tasks", { p_block_id: blockId, p_task_ids: orderedTaskIds });
  if (error) fail("reorder the block tasks", error);
}

/* ---------------------------------------------------------------- */
/* Pomodoro                                                          */
/* ---------------------------------------------------------------- */

/** Starts a pomodoro session. */
export async function startPomodoro(client: DoItClient, input: NewPomodoro): Promise<PomodoroSession> {
  const duration = input.durationSeconds;
  if (!(duration >= 1)) throw new DataError("Pick a pomodoro length.", "invalid_input");
  const phase: PomodoroPhase = input.phase ?? "focus";
  if (!POMODORO_PHASES.includes(phase)) throw new DataError("Invalid pomodoro phase.", "invalid_input");
  const targetEndAt = toISO(input.targetEndAt);
  const startedAt = input.startedAt !== undefined ? toISO(input.startedAt) : new Date().toISOString();
  if (new Date(targetEndAt).getTime() <= new Date(startedAt).getTime()) throw new DataError("The pomodoro must end after it starts.", "invalid_input");
  const { data, error } = await client
    .from("pomodoro_sessions")
    .insert({ task_id: input.taskId ?? null, block_id: input.blockId ?? null, target_end_at: targetEndAt, started_at: startedAt, duration_seconds: duration, phase })
    .select()
    .single();
  if (error) fail("start the pomodoro", error);
  return toPomodoroSession(data);
}

/** Marks a pomodoro as finished. */
export async function completePomodoro(client: DoItClient, id: string, completedAt = new Date()): Promise<PomodoroSession> {
  const { data, error } = await client.from("pomodoro_sessions").update({ completed_at: toISO(completedAt) }).eq("id", id).select().single();
  if (error) fail("finish the pomodoro", error);
  return toPomodoroSession(data);
}

/** Completes a focus session and marks its first undone task step done atomically. */
export async function completePomodoroAndAdvance(
  client: DoItClient,
  id: string,
): Promise<{ completedStepId: string | null; nextStepId: string | null }> {
  const { data, error } = await client.rpc("finish_pomodoro_and_advance", { p_session_id: id });
  if (error) fail("finish the focus session", error);
  const result = data?.[0];
  return { completedStepId: result?.completed_step_id ?? null, nextStepId: result?.next_step_id ?? null };
}

/** The user's most recent running pomodoro (not completed yet), or null. */
export async function getActivePomodoro(client: DoItClient, taskId?: string): Promise<PomodoroSession | null> {
  let query = client
    .from("pomodoro_sessions")
    .select("*")
    .is("completed_at", null)
    .order("started_at", { ascending: false })
    .limit(1);
  if (taskId) query = query.eq("task_id", taskId);
  const { data, error } = await query.maybeSingle();
  if (error) fail("load the pomodoro", error);
  return data ? toPomodoroSession(data) : null;
}

/** Finished focus sessions for one task, oldest first (for planner feedback). */
export async function getPomodoroHistory(client: DoItClient, taskId: string): Promise<PomodoroSession[]> {
  const { data, error } = await client
    .from("pomodoro_sessions")
    .select("*")
    .eq("task_id", taskId)
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: true });
  if (error) fail("load pomodoro history", error);
  return (data ?? []).map(toPomodoroSession);
}

/* ---------------------------------------------------------------- */
/* Weekly main items + TBD + carry-over                              */
/* ---------------------------------------------------------------- */

/** Weekly main-things items for the week containing `weekStart`, including undated (TBA) items. */
export async function getWeeklyMainItems(client: DoItClient, weekStart: string): Promise<TaskSummary[]> {
  const weekEnd = addDays(weekStart, 7);
  const { data, error } = await client
    .from("tasks")
    .select("*, steps(done, weight)")
    .eq("is_weekly_main", true)
    .order("deadline_end", { ascending: true });
  if (error) fail("load your weekly main things", error);
  return (data ?? [])
    .map(toTaskSummary)
    .filter((task) => task.deadlineTbd || (toDateString(new Date(task.deadlineEnd)) >= weekStart && toDateString(new Date(task.deadlineEnd)) < weekEnd));
}

export async function setDeadlineTbd(client: DoItClient, taskId: string, deadlineTbd: boolean): Promise<TaskBase> {
  const { data, error } = await client.from("tasks").update({ deadline_tbd: deadlineTbd }).eq("id", taskId).select().single();
  if (error) fail("save the deadline status", error);
  return toTaskBase(data);
}

/**
 * Open tasks that were scheduled before `today` and are still unfinished —
 * i.e. mini-tasks whose block started earlier than today. These are carry-over
 * candidates the app asks the user to reschedule ("tomorrow, or another day?").
 */
export async function getUnfinishedFromPreviousDays(client: DoItClient, today: string): Promise<UnfinishedTask[]> {
  const { data, error } = await client
    .from("block_tasks")
    .select("blocks!inner(date, start_at, id), tasks!inner(*, steps(done, weight))")
    .lt("blocks.date", today)
    .order("blocks.date", { ascending: false })
    .order("order_index", { ascending: true });
  if (error) fail("load unfinished work", error);
  const rows = (data ?? []) as Array<{
    blocks: { date: string; start_at: string; id: string };
    tasks: Tables<"tasks"> & { steps: Pick<Tables<"steps">, "done" | "weight">[] | null };
  }>;
  const out: UnfinishedTask[] = [];
  const seenTaskIds = new Set<string>();
  for (const r of rows) {
    const summary = toTaskSummary(r.tasks);
    if (summary.completedAt || summary.deadlineTbd || seenTaskIds.has(summary.id)) continue; // finished, waiting for a date, or already listed
    // Once a carried task has been given a future deadline, it is no longer a
    // daily carry-over prompt. Date-only comparison matches the planner's day key.
    if (toDateString(new Date(summary.deadlineEnd)) >= today) continue;
    seenTaskIds.add(summary.id);
    out.push({
      ...summary,
      fromDate: r.blocks.date,
      fromBlockId: r.blocks.id,
      blockStartAt: r.blocks.start_at,
    });
  }
  return out;
}

/* ---------------------------------------------------------------- */
/* Tiny date helpers (local app logic; kept here for reuse)          */
/* ---------------------------------------------------------------- */

/** Local "YYYY-MM-DD" of a Date in the caller's timezone. */
export function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toDateString(dt);
}

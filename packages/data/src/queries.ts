/**
 * Task and step data access. Every function takes the Supabase client as its first argument, so
 * the same code runs with a browser client, a server client (Next.js) or a React Native client.
 * Row Level Security in the database limits every call to the signed-in user's own rows.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import {
  DataError,
  LIMITS,
  checkLabel,
  toISO,
  toProfile,
  toStep,
  toTask,
  toTaskBase,
  toTaskSummary,
  validateNewTask,
  type NewTask,
  type Profile,
  type Step,
  type StepPatch,
  type Task,
  type TaskBase,
  type TaskPatch,
  type TaskSummary,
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
    p_deadline_end: toISO(input.deadlineEnd),
    p_theme_id: input.themeId,
    p_steps: steps,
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

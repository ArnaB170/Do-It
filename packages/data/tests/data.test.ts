import { describe, expect, it } from "vitest";
import {
  DataError, addStep, addTaskToBlock, completePomodoro, completePomodoroAndAdvance, createBlock, createTask, deleteStep, getActivePomodoro, getBlocksForDate, getBlocksWithTasksForDate, getBlockWithTasks,
  getPomodoroHistory, getTask, getTasks, getUnfinishedFromPreviousDays, getWeeklyMainItems, progressOf, reorderBlockTasks, reorderSteps, removeTaskFromBlock,
  setCurrentTask, setDeadlineTbd, startPomodoro, toggleStep, updateBlock, updateStep, updateTask, validateNewTask,
} from "../src";
import { fakeClient } from "./fake-client";

const taskRow = {
  id: "t1", user_id: "u1", title: "Launch", deadline_start: "2026-12-10T00:00:00Z", deadline_end: "2026-12-17T00:00:00Z",
  theme_id: "constellation", deadline_tbd: false, is_weekly_main: false, estimate_minutes: null,
  created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z", completed_at: null,
};
const blockRow = {
  id: "b1", user_id: "u1", date: "2026-12-28", start_at: "2026-12-28T09:00:00Z", end_at: "2026-12-28T11:00:00Z",
  order_index: 0, current_task_id: null, created_at: "2026-12-28T00:00:00Z", updated_at: "2026-12-28T00:00:00Z",
};
const pomoRow = {
  id: "p1", user_id: "u1", task_id: "t1", block_id: null, started_at: "2026-12-28T09:00:00Z",
  target_end_at: "2026-12-28T09:25:00Z", completed_at: null, duration_seconds: 1500, phase: "focus",
  created_at: "2026-12-28T09:00:00Z", updated_at: "2026-12-28T09:00:00Z",
};
const stepRow = (id: string, position: number, done = false, weight = 1) => ({
  id, task_id: "t1", label: `Step ${id}`, position, weight, done, completed_at: null, created_at: `2026-12-10T00:00:0${position}Z`,
});

describe("validation and progress", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const ok = { title: "Launch", deadlineEnd: "2026-12-20T00:00:00Z", themeId: "bonsai" as const, steps: [{ label: "a" }] };

  it("accepts a valid task", () => expect(validateNewTask(ok, now)).toEqual({}));
  it("reports each problem", () => {
    const e = validateNewTask({ title: " ", deadlineEnd: "2026-12-01T00:00:00Z", themeId: "nope" as never, steps: [{ label: " " }] }, now);
    expect(Object.keys(e).sort()).toEqual(["deadlineEnd", "steps", "themeId", "title"]);
  });
  it("weights progress like the scene engine", () => {
    expect(progressOf([{ done: true, weight: 3 }, { done: false, weight: 1 }])).toBe(0.75);
    expect(progressOf([])).toBe(0);
  });
});

describe("queries", () => {
  it("getTasks maps rows and computes progress", async () => {
    const { client, calls } = fakeClient(() => ({ data: [{ ...taskRow, steps: [{ done: true, weight: 1 }, { done: false, weight: 1 }] }], error: null }));
    const [t] = await getTasks(client);
    expect(t).toMatchObject({ id: "t1", themeId: "constellation", stepCount: 2, doneCount: 1, progress: 0.5, deadlineEnd: taskRow.deadline_end });
    expect(calls[0].table).toBe("tasks");
    expect(calls[0].chain[0]).toEqual(["select", ["*, steps(done, weight)"]]);
  });

  it("getTask orders steps by position and returns null when missing", async () => {
    const { client } = fakeClient(() => ({ data: { ...taskRow, steps: [stepRow("b", 1), stepRow("a", 0)] }, error: null }));
    const t = await getTask(client, "t1");
    expect(t!.steps.map((s) => s.id)).toEqual(["a", "b"]);
    const missing = fakeClient(() => ({ data: null, error: null }));
    expect(await getTask(missing.client, "nope")).toBeNull();
    const badId = fakeClient(() => ({ data: null, error: { message: "invalid input syntax for type uuid", code: "22P02" } }));
    expect(await getTask(badId.client, "not-a-uuid")).toBeNull();
  });

  it("createTask validates, trims and calls the transactional RPC", async () => {
    const { client, calls } = fakeClient(() => ({ data: "new-id", error: null }));
    const id = await createTask(client, { title: "  Launch ", deadlineEnd: new Date(Date.now() + 864e5), themeId: "potion-jar", steps: [{ label: " a " }, { label: "" }, { label: "b", weight: 2 }] });
    expect(id).toBe("new-id");
    expect(calls[0].rpc).toBe("create_task_with_steps");
    expect(calls[0].args).toMatchObject({ p_title: "Launch", p_theme_id: "potion-jar", p_steps: [{ label: "a", weight: 1 }, { label: "b", weight: 2 }] });
    await expect(createTask(client, { title: "", deadlineEnd: new Date(), themeId: "bonsai", steps: [] })).rejects.toBeInstanceOf(DataError);
    expect(calls).toHaveLength(1);
  });

  it("addStep appends after the last position", async () => {
    const { client, calls } = fakeClient((c) => (c.chain[0][0] === "select" ? { data: [{ position: 4 }], error: null } : { data: stepRow("n", 5), error: null }));
    const s = await addStep(client, "t1", { label: "  New  " });
    expect(s.position).toBe(5);
    expect(calls[1].chain[0]).toEqual(["insert", [{ task_id: "t1", label: "New", weight: 1, position: 5 }]]);
  });

  it("step updates, toggles, reorder and deletes hit the right tables", async () => {
    const { client, calls } = fakeClient((c) => ({ data: c.rpc ? null : stepRow("a", 0, true), error: null }));
    expect((await toggleStep(client, "a", true)).done).toBe(true);
    await updateStep(client, "a", { label: "Renamed" });
    await reorderSteps(client, "t1", ["b", "a"]);
    await deleteStep(client, "a");
    expect(calls.map((c) => c.table ?? c.rpc)).toEqual(["steps", "steps", "reorder_steps", "steps"]);
    expect(calls[0].chain[0]).toEqual(["update", [{ done: true }]]);
    expect(calls[2].args).toEqual({ p_task_id: "t1", p_step_ids: ["b", "a"] });
    await expect(updateStep(client, "a", { label: "   " })).rejects.toThrow(/needs a name/);
  });

  it("turns database errors into friendly DataErrors (keeping the code)", async () => {
    const { client } = fakeClient(() => ({ data: null, error: { message: "permission denied", code: "42501" } }));
    const err = await toggleStep(client, "a", true).catch((e) => e);
    expect(err).toBeInstanceOf(DataError);
    expect(err.message).toBe("Could not complete the step. Please try again.");
    expect(err.code).toBe("42501");
    const raised = fakeClient(() => ({ data: null, error: { message: "a task needs at least one step", code: "P0001" } }));
    await expect(updateTask(raised.client, "t1", { title: "x" })).rejects.toThrow("a task needs at least one step");
  });

  it("createTask passes the Jarvis flags and estimate through the RPC", async () => {
    const { client, calls } = fakeClient(() => ({ data: "new-id", error: null }));
    await createTask(client, {
      title: "Weekly thing",
      deadlineEnd: "2026-12-20T00:00:00Z",
      themeId: "bonsai",
      steps: [{ label: "step" }],
      deadlineTbd: true,
      isWeeklyMain: true,
      estimateMinutes: 60,
    });
    expect(calls[0].args).toMatchObject({ p_deadline_tbd: true, p_is_weekly_main: true, p_estimate_minutes: 60 });
    expect((calls[0].args as Record<string, unknown>).p_deadline_end).not.toBeUndefined();
  });

  it("updateTask and setDeadlineTbd map deadline_tbd", async () => {
    const { client, calls } = fakeClient(() => ({ data: { ...taskRow, deadline_tbd: true, is_weekly_main: true, estimate_minutes: 45 }, error: null }));
    const t = await setDeadlineTbd(client, "t1", true);
    expect(t.deadlineTbd).toBe(true);
    expect(calls[0].table).toBe("tasks");
    expect(calls[0].chain[0]).toEqual(["update", [{ deadline_tbd: true }]]);
    const patched = await updateTask(client, "t1", { isWeeklyMain: true, estimateMinutes: 45 });
    expect(patched.isWeeklyMain).toBe(true);
    expect(patched.estimateMinutes).toBe(45);
  });
});

describe("blocks", () => {
  it("getBlocksForDate queries by date and maps rows", async () => {
    const { client, calls } = fakeClient(() => ({ data: [blockRow], error: null }));
    const blocks = await getBlocksForDate(client, "2026-12-28");
    expect(blocks[0]).toMatchObject({ id: "b1", date: "2026-12-28", orderIndex: 0, currentTaskId: null });
    expect(calls[0].table).toBe("blocks");
    expect(calls[0].chain[0]).toEqual(["select", ["*"]]);
    expect(calls[0].chain[1]).toEqual(["eq", ["date", "2026-12-28"]]);
  });

  it("getBlockWithTasks embeds ordered mini-tasks", async () => {
    const data = { ...blockRow, block_tasks: [
      { block_id: "b1", task_id: "t1", order_index: 1, tasks: { ...taskRow, id: "t1", steps: [{ done: false, weight: 1 }] } },
      { block_id: "b1", task_id: "t0", order_index: 0, tasks: { ...taskRow, id: "t0", steps: [{ done: true, weight: 1 }] } },
    ] };
    const { client } = fakeClient(() => ({ data, error: null }));
    const block = await getBlockWithTasks(client, "b1");
    expect(block!.tasks.map((t) => t.id)).toEqual(["t0", "t1"]);
    expect(block!.tasks[0].progress).toBe(1);
    const missing = fakeClient(() => ({ data: null, error: null }));
    expect(await getBlockWithTasks(missing.client, "nope")).toBeNull();
  });

  it("gets a date's blocks with ordered mini-tasks in one query", async () => {
    const data = [{ ...blockRow, block_tasks: [
      { block_id: "b1", task_id: "t1", order_index: 1, tasks: { ...taskRow, id: "t1", steps: [{ done: false, weight: 1 }] } },
      { block_id: "b1", task_id: "t0", order_index: 0, tasks: { ...taskRow, id: "t0", steps: [{ done: true, weight: 1 }] } },
    ] }];
    const { client, calls } = fakeClient(() => ({ data, error: null }));
    const blocks = await getBlocksWithTasksForDate(client, "2026-12-28");
    expect(blocks[0].tasks.map((task) => task.id)).toEqual(["t0", "t1"]);
    expect(blocks[0].tasks[0].progress).toBe(1);
    expect(calls[0].chain[0]).toEqual(["select", [expect.stringContaining("block_tasks")]]);
    expect(calls[0].chain[1]).toEqual(["eq", ["date", "2026-12-28"]]);
  });

  it("createBlock calls the transactional RPC", async () => {
    const { client, calls } = fakeClient(() => ({ data: "b-new", error: null }));
    const id = await createBlock(client, { date: " 2026-12-28 ", startAt: "2026-12-28T09:00:00Z", endAt: "2026-12-28T11:00:00Z", taskIds: ["t1", "t2"] });
    expect(id).toBe("b-new");
    expect(calls[0].rpc).toBe("create_block_with_tasks");
    expect(calls[0].args).toMatchObject({ p_date: "2026-12-28", p_task_ids: ["t1", "t2"], p_order_index: 0 });
    await expect(createBlock(client, { date: "12/28", startAt: "2026-12-28T09:00", endAt: "2026-12-28T08:00" })).rejects.toBeInstanceOf(DataError);
  });

  it("updateBlock fetches current times when only one side changes", async () => {
    const { client, calls } = fakeClient((c) => (c.chain[0]?.[0] === "select"
      ? { data: { start_at: blockRow.start_at, end_at: blockRow.end_at }, error: null }
      : { data: { ...blockRow, end_at: "2026-12-28T12:00:00Z" }, error: null }));
    const b = await updateBlock(client, "b1", { endAt: "2026-12-28T12:00:00Z" });
    expect(b.endAt).toBe("2026-12-28T12:00:00Z");
    expect(calls[0].chain[0]).toEqual(["select", ["start_at, end_at"]]);
    expect(calls[1].chain[0][0]).toBe("update");
    expect(calls[1].chain[0][1][0]).toEqual({ end_at: "2026-12-28T12:00:00.000Z", start_at: "2026-12-28T09:00:00.000Z" });
  });

  it("task attaches, removes and reorders", async () => {
    const { client, calls } = fakeClient(() => ({ data: null, error: null }));
    await addTaskToBlock(client, "b1", "t1");
    await removeTaskFromBlock(client, "b1", "t1");
    await reorderBlockTasks(client, "b1", ["t2", "t1"]);
    expect(calls.map((c) => c.table ?? c.rpc)).toEqual(["block_tasks", "block_tasks", "block_tasks", "reorder_block_tasks"]);
    expect(calls[0].chain[0]).toEqual(["select", ["order_index"]]);
    expect(calls[1].chain[0]).toEqual(["insert", [{ block_id: "b1", task_id: "t1", order_index: 0 }]]);
    expect(calls[3].args).toEqual({ p_block_id: "b1", p_task_ids: ["t2", "t1"] });
  });

  it("setCurrentTask sends the RPC (and allows clearing)", async () => {
    const { client, calls } = fakeClient(() => ({ data: null, error: null }));
    await setCurrentTask(client, "b1", "t9");
    await setCurrentTask(client, "b1", null);
    expect(calls.map((c) => c.rpc)).toEqual(["set_block_current_task", "set_block_current_task"]);
    expect(calls[0].args).toEqual({ p_block_id: "b1", p_task_id: "t9" });
    expect(calls[1].args).toEqual({ p_block_id: "b1", p_task_id: null });
  });
});

describe("pomodoro", () => {
  it("startPomodoro validates and inserts", async () => {
    const { client, calls } = fakeClient(() => ({ data: pomoRow, error: null }));
    const p = await startPomodoro(client, { taskId: "t1", startedAt: "2026-12-28T09:00:00Z", targetEndAt: "2026-12-28T09:25:00Z", durationSeconds: 1500 });
    expect(p.phase).toBe("focus");
    expect(calls[0].table).toBe("pomodoro_sessions");
    expect(calls[0].chain[0]).toEqual(["insert", [expect.objectContaining({ duration_seconds: 1500, phase: "focus", task_id: "t1" })]]);
    await expect(startPomodoro(client, { targetEndAt: "2026-12-28T09:25", durationSeconds: 0 })).rejects.toThrow(/length/);
    await expect(startPomodoro(client, { targetEndAt: "2026-12-28T09:25", durationSeconds: 1500, phase: "nap" as never })).rejects.toThrow(/phase/);
  });

  it("completePomodoro stamps completed_at", async () => {
    const { client, calls } = fakeClient(() => ({ data: { ...pomoRow, completed_at: "2026-12-28T09:25:00Z" }, error: null }));
    const p = await completePomodoro(client, "p1", new Date("2026-12-28T09:25:00Z"));
    expect(p.completedAt).toBe("2026-12-28T09:25:00Z");
    expect(calls[0].chain[0]).toEqual(["update", [{ completed_at: "2026-12-28T09:25:00.000Z" }]]);
  });

  it("getActivePomodoro returns the newest running session or null", async () => {
    const { client } = fakeClient(() => ({ data: pomoRow, error: null }));
    expect((await getActivePomodoro(client))!.id).toBe("p1");
    expect(await getActivePomodoro(fakeClient(() => ({ data: null, error: null })).client)).toBeNull();
  });

  it("getPomodoroHistory only fetches finished sessions", async () => {
    const { client, calls } = fakeClient(() => ({ data: [pomoRow], error: null }));
    await getPomodoroHistory(client, "t1");
    expect(calls[0].chain[0]).toEqual(["select", ["*"]]);
  });
});

describe("weekly + carry-over", () => {
  it("getWeeklyMainItems scopes by the week window", async () => {
    const inWeek = { ...taskRow, id: "in-week", is_weekly_main: true, deadline_end: "2026-12-17T18:00:00Z" };
    const outOfWeek = { ...taskRow, id: "out-of-week", is_weekly_main: true, deadline_end: "2027-01-05T18:00:00Z" };
    const undated = { ...taskRow, id: "undated", is_weekly_main: true, deadline_tbd: true, deadline_end: "2099-12-31T00:00:00Z" };
    const { client, calls } = fakeClient(() => ({ data: [inWeek, outOfWeek, undated], error: null }));
    const items = await getWeeklyMainItems(client, "2026-12-14");
    expect(items.map((item) => item.id)).toEqual(["in-week", "undated"]);
    expect(items[0].isWeeklyMain).toBe(true);
    expect(items[1].deadlineTbd).toBe(true);
    expect(calls[0].chain[1]).toEqual(["eq", ["is_weekly_main", true]]);
  });

  it("can scope the active pomodoro to one task", async () => {
    const { client, calls } = fakeClient(() => ({ data: pomoRow, error: null }));
    await getActivePomodoro(client, "t1");
    expect(calls[0].chain).toContainEqual(["eq", ["task_id", "t1"]]);
  });

  it("atomically finishes a focus session and returns the completed and next steps", async () => {
    const { client, calls } = fakeClient(() => ({ data: [{ completed_step_id: "s1", next_step_id: "s2" }], error: null }));
    await expect(completePomodoroAndAdvance(client, "p1")).resolves.toEqual({ completedStepId: "s1", nextStepId: "s2" });
    expect(calls[0].rpc).toBe("finish_pomodoro_and_advance");
    expect(calls[0].args).toEqual({ p_session_id: "p1" });
  });

  it("getUnfinishedFromPreviousDays skips completed tasks and flattens block context", async () => {
    const doneRow = { ...taskRow, id: "t-done", completed_at: "2026-12-27T10:00:00Z", steps: [{ done: true, weight: 1 }] };
    const openRow = { ...taskRow, id: "t-open", steps: [{ done: false, weight: 1 }] };
    const data = [
      { blocks: { date: "2026-12-26", start_at: "2026-12-26T09:00:00Z", id: "b-y" }, tasks: doneRow },
      { blocks: { date: "2026-12-27", start_at: "2026-12-27T09:00:00Z", id: "b-x" }, tasks: openRow },
    ];
    const { client, calls } = fakeClient(() => ({ data, error: null }));
    const out = await getUnfinishedFromPreviousDays(client, "2026-12-28");
    expect(out.map((u) => u.id)).toEqual(["t-open"]);
    expect(out[0]).toMatchObject({ fromDate: "2026-12-27", fromBlockId: "b-x", blockStartAt: "2026-12-27T09:00:00Z" });
    expect(calls[0].chain[0]).toEqual(["select", [expect.stringContaining("blocks!inner")]]);
  });

  it("does not nag for carry-over tasks already moved to a future date or marked TBA", async () => {
    const alreadyMoved = { ...taskRow, id: "t-moved", deadline_end: "2026-12-30T18:00:00Z", steps: [{ done: false, weight: 1 }] };
    const tbd = { ...taskRow, id: "t-tbd", deadline_tbd: true, steps: [{ done: false, weight: 1 }] };
    const data = [alreadyMoved, tbd].map((task) => ({
      blocks: { date: "2026-12-27", start_at: "2026-12-27T09:00:00Z", id: "b-old" },
      tasks: task,
    }));
    const { client } = fakeClient(() => ({ data, error: null }));
    expect(await getUnfinishedFromPreviousDays(client, "2026-12-28")).toEqual([]);
  });
});

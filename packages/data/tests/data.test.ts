import { describe, expect, it } from "vitest";
import {
  DataError, addStep, createTask, deleteStep, getTask, getTasks, progressOf, reorderSteps, toggleStep, updateStep, updateTask, validateNewTask,
} from "../src";
import { fakeClient } from "./fake-client";

const taskRow = {
  id: "t1", user_id: "u1", title: "Launch", deadline_start: "2026-12-10T00:00:00Z", deadline_end: "2026-12-17T00:00:00Z",
  theme_id: "constellation", created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z", completed_at: null,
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
});

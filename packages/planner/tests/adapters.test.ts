import { describe, expect, it } from "vitest";
import { fromTaskSummary, fromUnfinishedTask, fromWeeklyTask } from "../src";
import type { TaskSummary, UnfinishedTask } from "@do-it/data";

const summary: TaskSummary = {
  id: "t1",
  userId: "u1",
  title: "Write report",
  deadlineStart: "2026-12-27T09:00:00Z",
  deadlineEnd: "2026-12-29T18:00:00Z",
  deadlineTbd: false,
  isWeeklyMain: true,
  estimateMinutes: 45,
  themeId: "bonsai",
  createdAt: "2026-12-24T09:00:00Z",
  updatedAt: "2026-12-24T09:00:00Z",
  completedAt: null,
  stepCount: 3,
  doneCount: 1,
  progress: 1 / 3,
};

describe("adapters", () => {
  it("fromTaskSummary maps a task 1:1", () => {
    const item = fromTaskSummary(summary);
    expect(item).toMatchObject({
      id: "t1",
      title: "Write report",
      estimateMinutes: 45,
      stepCount: 3,
      deadlineEnd: "2026-12-29T18:00:00Z",
      deadlineTbd: false,
      isWeeklyMain: true,
      slippedDays: 0,
    });
  });

  it("nulls the deadline for TBD tasks", () => {
    const item = fromTaskSummary({ ...summary, deadlineTbd: true });
    expect(item.deadlineEnd).toBeNull();
    expect(item.deadlineTbd).toBe(true);
  });

  it("fromUnfinishedTask derives slip depth from the last block date", () => {
    const u: UnfinishedTask = {
      ...summary,
      id: "t2",
      completedAt: null,
      fromDate: "2026-12-26",
      fromBlockId: "b1",
      blockStartAt: "2026-12-26T09:00:00Z",
    };
    expect(fromUnfinishedTask(u, "2026-12-28").slippedDays).toBe(2);
  });

  it("fromWeeklyTask applies the weekly list order", () => {
    expect(fromWeeklyTask(summary, 4).weeklyOrder).toBe(4);
  });
});
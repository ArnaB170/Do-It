/**
 * Adapters from @do-it/data types to planner items, so callers never build
 * PlanItem fields by hand.
 */
import type { TaskSummary, UnfinishedTask } from "@do-it/data";
import type { PlanItem } from "./types";

/** Whole days between `today` and a local date string; negative when the date is in the past. */
function daysBetween(date: string, today: string): number {
  const [y1, m1, d1] = date.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  const a = new Date(y1, m1 - 1, d1).getTime();
  const b = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function fromTaskSummary(task: TaskSummary): PlanItem {
  return {
    id: task.id,
    title: task.title,
    estimateMinutes: task.estimateMinutes,
    stepCount: task.stepCount,
    deadlineEnd: task.deadlineTbd ? null : task.deadlineEnd,
    deadlineTbd: task.deadlineTbd,
    isWeeklyMain: task.isWeeklyMain,
    slippedDays: 0,
    weeklyOrder: 0,
    completedAt: task.completedAt,
  };
}

/** Carry-over items get their slip depth from the block they last belonged to. */
export function fromUnfinishedTask(task: UnfinishedTask, today: string): PlanItem {
  const base = fromTaskSummary(task);
  base.slippedDays = task.fromDate ? Math.round(daysBetween(task.fromDate, today)) : 0;
  return base;
}

/** Weekly main-things items keep their weekly list order as a tie-breaker. */
export function fromWeeklyTask(task: TaskSummary, weeklyIndex: number): PlanItem {
  const base = fromTaskSummary(task);
  base.weeklyOrder = weeklyIndex;
  return base;
}
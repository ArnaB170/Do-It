import { NextResponse } from "next/server";
import { createBlock, getTasks, setCurrentTask, toDateString, type TaskSummary } from "@do-it/data";
import { createPlanner, fromTaskSummary } from "@do-it/planner";
import { getUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Plans a day with the Jarvis rules and writes the result (blocks + "do this now")
 * into the database. The rule-based planner never asks the user to think: it takes
 * the selected tasks and a block count and produces sized, ordered blocks.
 *
 * Body: { date, taskIds, blockCount? }
 */
export async function POST(request: Request) {
  const { supabase, user } = await getUser();
  if (!supabase || !user) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { date?: string; taskIds?: unknown; blockCount?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : toDateString(new Date());
  const taskIds = Array.isArray(body.taskIds) ? body.taskIds.filter((x): x is string => typeof x === "string") : [];
  const blockCount = typeof body.blockCount === "number" ? body.blockCount : undefined;

  // The user's task list is the day's raw material (carry-over, weekly, today's picks).
  const tasks = await getTasks(supabase);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const selected = taskIds.map((id) => byId.get(id)).filter((t): t is TaskSummary => Boolean(t));
  if (selected.length === 0) return NextResponse.json({ error: "Nothing selected to plan." }, { status: 400 });

  const plan = createPlanner().planDay({
    date,
    items: selected.map((t) => fromTaskSummary(t)),
    blockCount,
  });

  // Persist: one block per BlockPlan, then point "Do this now" at the first task.
  const blockIds: string[] = [];
  for (const b of plan.blocks) {
    blockIds.push(await createBlock(supabase, { date, startAt: b.start, endAt: b.end, orderIndex: b.orderIndex, taskIds: b.taskIds }));
  }
  if (blockIds.length && plan.blocks[0]?.taskIds.length) {
    await setCurrentTask(supabase, blockIds[0], plan.blocks[0].taskIds[0]);
  }

  return NextResponse.json({ plainText: plan.plainText, reason: plan.reason, tbdItems: plan.tbdItems.map((i) => i.title), blocks: plan.blocks });
}
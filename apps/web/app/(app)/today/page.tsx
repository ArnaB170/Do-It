import { getBlocksForDate, getTasks, getUnfinishedFromPreviousDays, getWeeklyMainItems, toDateString } from "@do-it/data";
import { getUser } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { fromWeeklyTask } from "@do-it/planner";
import type { UnfinishedTask, TaskSummary } from "@do-it/data";
import ui from "@/app/ui.module.css";
import { TodayForm } from "./TodayForm";
import { formatDay } from "./format";

export const metadata = { title: "Today · Do-It" };
export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const { supabase, user } = await getUser();

  let blocks: Awaited<ReturnType<typeof getBlocksForDate>> = [];
  let tasks: TaskSummary[] = [];
  let carryOver: UnfinishedTask[] = [];
  let weekly: TaskSummary[] = [];
  let loadError: string | null = null;

  if (supabase && user) {
    try {
      const [b, t, c, w] = await Promise.all([
        getBlocksForDate(supabase, toDateString(new Date())),
        getTasks(supabase),
        getUnfinishedFromPreviousDays(supabase, toDateString(new Date())),
        getWeeklyMainItems(supabase, toDateString(new Date())),
      ]);
      // Weekly items are the planner's priority raw material (they carry weekly order).
      blocks = b;
      tasks = t.filter((task) => !task.isWeeklyMain); // weekly main things live in `weekly`
      carryOver = c;
      weekly = w;
    } catch (e) {
      loadError = e instanceof Error ? e.message : "Could not load your day.";
    }
  }

  const openTasks = tasks.filter((t) => !t.completedAt);

  return (
    <main className={ui.main}>
      <div className={ui.pageHead}>
        <div>
          <h1 className={ui.h1}>Today</h1>
          <p className={ui.sub}>{formatDay(new Date())}</p>
        </div>
      </div>

      {!supabase ? (
        <NotConfigured />
      ) : loadError ? (
        <div className={ui.notice} role="alert">{loadError}</div>
      ) : (
        <TodayForm
          blocks={blocks}
          carryOver={carryOver}
          weekly={weekly.map((t, index) => fromWeeklyTask(t, index))}
          openTasks={openTasks}
        />
      )}
    </main>
  );
}
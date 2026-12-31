import { getBlocksWithTasksForDate, getTasks, getUnfinishedFromPreviousDays, getWeeklyMainItems, toDateString } from "@do-it/data";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { fromWeeklyTask } from "@do-it/planner";
import type { UnfinishedTask, TaskSummary } from "@do-it/data";
import ui from "@/app/ui.module.css";
import { TodayForm } from "./TodayForm";
import { formatDay } from "./format";

export const metadata = { title: "Today · Do-It" };
export const dynamic = "force-dynamic";

function mondayOf(date: Date): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return toDateString(monday);
}

export default async function TodayPage() {
  const { supabase, user } = await getUser();

  let blocks: Awaited<ReturnType<typeof getBlocksWithTasksForDate>> = [];
  let tasks: TaskSummary[] = [];
  let needsDate: TaskSummary[] = [];
  let carryOver: UnfinishedTask[] = [];
  let weekly: TaskSummary[] = [];
  let loadError: string | null = null;

  if (supabase && user) {
    try {
      const [b, t, c, w] = await Promise.all([
        getBlocksWithTasksForDate(supabase, toDateString(new Date())),
        getTasks(supabase),
        getUnfinishedFromPreviousDays(supabase, toDateString(new Date())),
        getWeeklyMainItems(supabase, mondayOf(new Date())),
      ]);
      // Weekly items are the planner's priority raw material (they carry weekly order).
      blocks = b;
      tasks = t.filter((task) => !task.isWeeklyMain && !task.deadlineTbd); // weekly and TBA items have separate surfaces
      needsDate = t.filter((task) => task.deadlineTbd && !task.completedAt);
      carryOver = c;
      weekly = w.filter((task) => !task.deadlineTbd);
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
        <Link href="/week" className={`${ui.btn} ${ui.primary}`}>Plan this week</Link>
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
          needsDate={needsDate}
        />
      )}
    </main>
  );
}

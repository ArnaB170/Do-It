import { getTasks, getWeeklyMainItems, toDateString, type TaskSummary } from "@do-it/data";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { WeeklyIntake } from "./WeeklyIntake";
import ui from "@/app/ui.module.css";

export const metadata = { title: "This week · Do-It" };
export const dynamic = "force-dynamic";

export function mondayOf(date: Date): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offset);
  return toDateString(monday);
}

function weekLabel(weekStart: string): string {
  const start = new Date(`${weekStart}T12:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  return `${fmt.format(start)}–${fmt.format(end)}`;
}

export default async function WeekPage() {
  const { supabase, user } = await getUser();
  const weekStart = mondayOf(new Date());
  let weekly: TaskSummary[] = [];
  let open: TaskSummary[] = [];
  let loadError: string | null = null;

  if (supabase && user) {
    try {
      [weekly, open] = await Promise.all([
        getWeeklyMainItems(supabase, weekStart),
        getTasks(supabase).then((tasks) => tasks.filter((task) => !task.completedAt && !task.isWeeklyMain && !task.deadlineTbd)),
      ]);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "Could not load this week.";
    }
  }

  return (
    <main className={ui.main}>
      <div className={ui.pageHead}>
        <div>
          <h1 className={ui.h1}>This week</h1>
          <p className={ui.sub}>{weekLabel(weekStart)} · Set a few main things; Jarvis will carry them into daily planning.</p>
        </div>
        <Link href="/today" className={`${ui.btn} ${ui.primary}`}>Today&apos;s plan</Link>
      </div>

      {!supabase ? <NotConfigured /> : loadError ? (
        <div className={ui.notice} role="alert">{loadError}</div>
      ) : (
        <WeeklyIntake weekStart={weekStart} initialItems={weekly} openTasks={open} />
      )}
    </main>
  );
}

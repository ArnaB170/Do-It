import Link from "next/link";
import { getTasks, type TaskSummary } from "@do-it/data";
import { getUser } from "@/lib/supabase/server";
import { THEME_META } from "@/lib/themes-meta";
import { ThemeSwatch } from "@/components/ThemeSwatch";
import { LocalTime } from "@/components/LocalTime";
import { NotConfigured } from "@/components/NotConfigured";
import { IconPlus } from "@/components/Icons";
import ui from "@/app/ui.module.css";
import s from "./tasks.module.css";

export const metadata = { title: "Tasks · Do-It" };
export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const { supabase, user } = await getUser();
  let tasks: TaskSummary[] = [];
  let loadError: string | null = null;
  if (supabase && user) {
    try { tasks = await getTasks(supabase); } catch (e) { loadError = e instanceof Error ? e.message : "Could not load your tasks."; }
  }
  const open = tasks.filter((t) => !t.completedAt);
  const done = tasks.filter((t) => t.completedAt);

  return (
    <main className={ui.main}>
      <div className={ui.pageHead}>
        <div>
          <h1 className={ui.h1}>Your tasks</h1>
          <p className={ui.sub}>{tasks.length ? `${open.length} in progress · ${done.length} done` : "Break something big into steps and watch it come together."}</p>
        </div>
        {supabase && <Link href="/tasks/new" className={`${ui.btn} ${ui.primary}`}><IconPlus /> New task</Link>}
      </div>

      {!supabase ? <NotConfigured /> : loadError ? <div className={ui.notice} role="alert">{loadError}</div> : tasks.length === 0 ? (
        <div className={s.empty}>
          <div className={s.emptyArt} aria-hidden="true">
            {(["bonsai", "night-skyline", "potion-jar", "constellation"] as const).map((id) => <ThemeSwatch key={id} id={id} size={34} />)}
          </div>
          <h2 className={s.emptyTitle}>No tasks yet</h2>
          <p className={ui.muted}>Create one, pick a scene, and every step you finish moves it forward.</p>
          <Link href="/tasks/new" className={`${ui.btn} ${ui.primary} ${ui.lg}`}><IconPlus /> Create your first task</Link>
        </div>
      ) : (
        <>
          <TaskList tasks={open} />
          {done.length > 0 && (
            <>
              <h2 className={`${ui.h2} ${s.sectionTitle}`}>Completed</h2>
              <TaskList tasks={done} />
            </>
          )}
        </>
      )}
    </main>
  );
}

function TaskList({ tasks }: { tasks: TaskSummary[] }) {
  return (
    <ul className={s.list}>
      {tasks.map((t) => {
        const pct = Math.round(t.progress * 100);
        return (
          <li key={t.id}>
            <Link href={`/tasks/${t.id}`} className={s.row}>
              <ThemeSwatch id={t.themeId} size={36} />
              <div className={s.info}>
                <div className={s.title}>{t.title}</div>
                <div className={s.meta}>
                  {t.completedAt ? <>Finished <LocalTime iso={t.completedAt} /></> : <>Due <LocalTime iso={t.deadlineEnd} relative /></>}
                  <span className={s.dot} aria-hidden="true">·</span>
                  <span>{THEME_META[t.themeId].name}</span>
                </div>
              </div>
              <div className={s.progress}>
                <div className={s.pctRow}>
                  <span className={`${s.pct} ${ui.num}`}>{pct}%</span>
                  <span className={`${ui.faint} ${ui.num} ${s.count}`}>{t.doneCount}/{t.stepCount}</span>
                </div>
                <div className={ui.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${t.title} progress`}>
                  <div className={ui.barFill} data-done={t.progress >= 1} style={{ transform: `scaleX(${t.progress})` }} />
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

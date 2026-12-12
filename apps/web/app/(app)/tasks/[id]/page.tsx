import { notFound } from "next/navigation";
import { getTask } from "@do-it/data";
import { getUser } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import ui from "@/app/ui.module.css";
import { TaskView } from "./TaskView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  const task = supabase && user ? await getTask(supabase, id).catch(() => null) : null;
  return { title: task ? `${task.title} · Do-It` : "Task · Do-It" };
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!supabase) return <main className={ui.main}><NotConfigured /></main>;
  if (!user) notFound(); // middleware normally redirects first
  const task = await getTask(supabase, id);
  if (!task) notFound();
  return <TaskView initial={task} />;
}

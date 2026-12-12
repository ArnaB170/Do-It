import { supabaseEnv } from "@/lib/supabase/env";
import { NotConfigured } from "@/components/NotConfigured";
import ui from "@/app/ui.module.css";
import { NewTaskForm } from "./NewTaskForm";

export const metadata = { title: "New task · Do-It" };

export default function NewTaskPage() {
  return (
    <main className={ui.main}>
      <div className={ui.pageHead}>
        <div>
          <h1 className={ui.h1}>New task</h1>
          <p className={ui.sub}>Name it, set a deadline, pick a scene and list the steps.</p>
        </div>
      </div>
      {supabaseEnv() ? <NewTaskForm /> : <NotConfigured />}
    </main>
  );
}

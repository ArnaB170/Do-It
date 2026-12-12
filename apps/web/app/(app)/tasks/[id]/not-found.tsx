import Link from "next/link";
import ui from "@/app/ui.module.css";

export default function TaskNotFound() {
  return (
    <main className={`${ui.main} ${ui.narrow}`}>
      <div className={ui.notice}>
        This task doesn&rsquo;t exist, or it belongs to another account. <Link href="/tasks">Back to your tasks</Link>
      </div>
    </main>
  );
}

import ui from "@/app/ui.module.css";

export function NotConfigured() {
  return (
    <div className={ui.notice}>
      Supabase is not configured yet. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
      <code>apps/web/.env.local</code>, then restart <code>pnpm dev</code>. The <a href="/demo">demo</a> works without it.
    </div>
  );
}

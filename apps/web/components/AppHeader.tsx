import Link from "next/link";
import { getProfile } from "@do-it/data";
import { getUser } from "@/lib/supabase/server";
import ui from "@/app/ui.module.css";
import { AccountMenu } from "./AccountMenu";
import { NavLinks } from "./NavLinks";

export async function AppHeader() {
  const { supabase, user } = await getUser();
  const profile = supabase && user ? await getProfile(supabase, user.id).catch(() => null) : null;
  return (
    <header className={ui.header}>
      <div className={ui.headerInner}>
        <Link href="/tasks" className={ui.brand}><span className={ui.brandMark} aria-hidden="true" /> Do-It</Link>
        <NavLinks />
        {user && <AccountMenu email={user.email ?? ""} name={profile?.displayName ?? null} />}
      </div>
    </header>
  );
}

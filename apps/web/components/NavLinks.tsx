"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ui from "@/app/ui.module.css";

export function NavLinks() {
  const path = usePathname();
  const link = (href: string, label: string, active: boolean) => (
    <Link href={href} className={ui.navLink} aria-current={active ? "page" : undefined}>{label}</Link>
  );
  return (
    <nav className={ui.nav} aria-label="Main">
      {link("/today", "Today", path.startsWith("/today"))}
      {link("/week", "This week", path.startsWith("/week"))}
      {link("/tasks", "Tasks", path.startsWith("/tasks"))}
      {link("/demo", "Demo", path.startsWith("/demo"))}
    </nav>
  );
}

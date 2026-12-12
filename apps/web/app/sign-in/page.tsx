import { Suspense } from "react";
import { supabaseEnv } from "@/lib/supabase/env";
import { SignInForm } from "./SignInForm";
import s from "./sign-in.module.css";

export const metadata = { title: "Sign in · Do-It" };

export default function SignInPage() {
  return (
    <main className={s.page}>
      <div className={s.card}>
        <div className={s.brand}><span className={s.mark} aria-hidden="true" /> Do-It</div>
        <h1 className={s.title}>Sign in</h1>
        <p className={s.sub}>We&rsquo;ll email you a sign-in link. No password needed.</p>
        <Suspense>
          <SignInForm configured={!!supabaseEnv()} />
        </Suspense>
      </div>
      <a className={s.demo} href="/demo">Just looking? Try the demo</a>
    </main>
  );
}

"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import ui from "@/app/ui.module.css";
import s from "./sign-in.module.css";

const COOLDOWN = 30;

export function SignInForm({ configured }: { configured: boolean }) {
  const params = useSearchParams();
  const next = params.get("next") ?? "/tasks";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(params.get("error"));
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError("Enter a valid email address."); return; }
    setError(null);
    setState("sending");
    try {
      const redirect = new URL("/auth/callback", window.location.origin);
      redirect.searchParams.set("next", next.startsWith("/") && !next.startsWith("//") ? next : "/tasks");
      const { error } = await getBrowserClient().auth.signInWithOtp({ email: address, options: { emailRedirectTo: redirect.toString() } });
      if (error) throw error;
      setState("sent");
      setWait(COOLDOWN);
    } catch (err) {
      setState("idle");
      const msg = err instanceof Error ? err.message : "";
      setError(/rate|seconds/i.test(msg) ? "Too many requests. Wait a minute and try again." : "We couldn't send the link. Check the address and try again.");
    }
  }

  if (!configured) {
    return <p className={s.error} role="alert">Sign-in isn&rsquo;t configured. Add the Supabase URL and anon key to <code>apps/web/.env.local</code>.</p>;
  }

  if (state === "sent") {
    return (
      <div className={s.sent} role="status">
        <div className={s.sentIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 6.5h16v11H4z M4.5 7l7.5 6 7.5-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </div>
        <p className={s.sentTitle}>Check your email</p>
        <p className={s.sub}>We sent a sign-in link to <strong>{email.trim()}</strong>. Open it on this device.</p>
        <div className={s.row}>
          <button className={ui.btn} onClick={() => send()} disabled={wait > 0}>{wait > 0 ? <span className={ui.num}>Resend in {wait}s</span> : "Resend link"}</button>
          <button className={`${ui.btn} ${ui.ghost}`} onClick={() => { setState("idle"); setError(null); }}>Use a different email</button>
        </div>
        {error && <p className={s.error} role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <form className={s.form} onSubmit={send} noValidate>
      <label className={ui.field}>
        <span className={ui.label}>Email</span>
        <input
          className={ui.input}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "signin-error" : undefined}
        />
      </label>
      {error && <p id="signin-error" className={s.error} role="alert">{error}</p>}
      <button className={`${ui.btn} ${ui.primary} ${ui.lg}`} type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}

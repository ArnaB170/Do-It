"use client";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { getBrowserClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/safe-next";
import ui from "@/app/ui.module.css";
import s from "./sign-in.module.css";

type Mode = "sign-in" | "sign-up";
const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Supabase Auth error → message a person can act on. */
function friendly(err: AuthError | Error, mode: Mode): string {
  const code = "code" in err ? (err as AuthError).code : undefined;
  const msg = err.message ?? "";
  switch (code) {
    case "invalid_credentials":
      return "That email and password don't match. Check them and try again.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Sign in instead.";
    case "weak_password":
      return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
    case "email_not_confirmed":
      return "This account isn't confirmed yet. Check your email for the confirmation link.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a minute and try again.";
    case "signup_disabled":
      return "New sign-ups are turned off for this app.";
    case "email_address_invalid":
      return "Enter a valid email address.";
  }
  if (/invalid login credentials/i.test(msg)) return "That email and password don't match. Check them and try again.";
  if (/already registered/i.test(msg)) return "An account with this email already exists. Sign in instead.";
  if (/password/i.test(msg) && /(characters|short|weak)/i.test(msg)) return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
  if (/fetch|network/i.test(msg)) return "Can't reach the server. Check your connection and try again.";
  return mode === "sign-in" ? "We couldn't sign you in. Please try again." : "We couldn't create your account. Please try again.";
}

export function SignInForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "sign-up" ? "sign-up" : "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [field, setField] = useState<"email" | "password" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setField(null);
    setNotice(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const address = email.trim();
    if (!EMAIL_RE.test(address)) { setField("email"); setError("Enter a valid email address."); return; }
    if (mode === "sign-up" && password.length < MIN_PASSWORD) { setField("password"); setError(`Use at least ${MIN_PASSWORD} characters for your password.`); return; }
    if (!password) { setField("password"); setError("Enter your password."); return; }
    setError(null);
    setField(null);
    setBusy(true);
    try {
      const supabase = getBrowserClient();
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
      } else {
        const callback = new URL("/auth/callback", window.location.origin);
        callback.searchParams.set("next", next);
        const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: callback.toString() } });
        if (error) throw error;
        // With "Confirm email" on, Supabase returns no session (and an empty identities list for an existing email).
        if (!data.session) {
          setBusy(false);
          if (data.user && data.user.identities?.length === 0) { setError("An account with this email already exists. Sign in instead."); return; }
          setNotice("Account created. Confirm it from the email we sent, then sign in.");
          setMode("sign-in");
          return;
        }
      }
      // Session cookies are set; the server (middleware, pages) now sees the user.
      router.replace(next);
      router.refresh();
    } catch (err) {
      setBusy(false);
      const m = friendly(err as AuthError, mode);
      setField(/password/i.test(m) && !/email and password/.test(m) ? "password" : /email address/i.test(m) ? "email" : null);
      setError(m);
    }
  }

  if (!configured) {
    return <p className={s.error} role="alert">Sign-in isn&rsquo;t configured. Add the Supabase URL and anon key to <code>apps/web/.env.local</code>.</p>;
  }

  const isSignUp = mode === "sign-up";
  return (
    <>
      <div className={s.tabs} role="tablist" aria-label="Account">
        <button type="button" role="tab" aria-selected={!isSignUp} className={s.tab} data-active={!isSignUp} onClick={() => switchMode("sign-in")}>Sign in</button>
        <button type="button" role="tab" aria-selected={isSignUp} className={s.tab} data-active={isSignUp} onClick={() => switchMode("sign-up")}>Create account</button>
      </div>

      <form className={s.form} onSubmit={submit} noValidate aria-describedby={error ? "auth-error" : undefined}>
        <label className={ui.field}>
          <span className={ui.label}>Email</span>
          <input
            className={ui.input}
            type="email"
            name="email"
            inputMode="email"
            autoComplete={isSignUp ? "email" : "username"}
            autoFocus
            placeholder="you@example.com"
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (field === "email") { setError(null); setField(null); } }}
            aria-invalid={field === "email"}
          />
        </label>

        <div className={ui.field}>
          <div className={s.labelRow}>
            <label className={ui.label} htmlFor="password">Password</label>
            {!isSignUp && (
              <span className={s.forgot}>
                <span role="link" aria-disabled="true" className={s.forgotLink} title="Password reset is coming soon">Forgot password?</span>
                <span className={s.soon}>Coming soon</span>
              </span>
            )}
          </div>
          <div className={s.passwordWrap}>
            <input
              id="password"
              className={ui.input}
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              minLength={isSignUp ? MIN_PASSWORD : undefined}
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (field === "password") { setError(null); setField(null); } }}
              aria-invalid={field === "password"}
              aria-describedby={isSignUp ? "password-hint" : undefined}
            />
            <button type="button" className={s.reveal} onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {isSignUp && <span id="password-hint" className={ui.hint}>At least {MIN_PASSWORD} characters.</span>}
        </div>

        {error && <p id="auth-error" className={s.error} role="alert">{error}</p>}
        {notice && <p className={s.notice} role="status">{notice}</p>}

        <button className={`${ui.btn} ${ui.primary} ${ui.lg}`} type="submit" disabled={busy}>
          {busy ? (isSignUp ? "Creating account…" : "Signing in…") : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className={s.switch}>
        {isSignUp ? "Already have an account? " : "New to Do-It? "}
        <button type="button" className={s.switchBtn} onClick={() => switchMode(isSignUp ? "sign-in" : "sign-up")}>
          {isSignUp ? "Sign in" : "Create an account"}
        </button>
      </p>
    </>
  );
}

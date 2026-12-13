/** Maps Supabase auth errors to friendly copy (same wording as the website). Pure, unit-tested. */
export const MIN_PASSWORD = 8;
export type AuthMode = "sign-in" | "sign-up";

export interface FriendlyError {
  message: string;
  /** Which field to highlight, if any. */
  field: "email" | "password" | null;
}

const WRONG = "That email and password don't match. Check them and try again.";
const EXISTS = "An account with this email already exists. Sign in instead.";
const WEAK = `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;

export function friendlyAuthError(err: { message?: string; code?: string } | null | undefined, mode: AuthMode): FriendlyError {
  const code = err?.code;
  const msg = err?.message ?? "";
  switch (code) {
    case "invalid_credentials": return { message: WRONG, field: "password" };
    case "user_already_exists":
    case "email_exists": return { message: EXISTS, field: "email" };
    case "weak_password": return { message: WEAK, field: "password" };
    case "email_not_confirmed": return { message: "This account isn't confirmed yet. Confirm it from the email we sent, then sign in.", field: null };
    case "over_request_rate_limit":
    case "over_email_send_rate_limit": return { message: "Too many attempts. Wait a minute and try again.", field: null };
    case "signup_disabled": return { message: "New sign-ups are turned off for this app.", field: null };
    case "email_address_invalid":
    case "validation_failed": return { message: "Enter a valid email address.", field: "email" };
  }
  if (/invalid login credentials/i.test(msg)) return { message: WRONG, field: "password" };
  if (/already registered/i.test(msg)) return { message: EXISTS, field: "email" };
  if (/password/i.test(msg) && /(characters|short|weak)/i.test(msg)) return { message: WEAK, field: "password" };
  if (/fetch|network|timed? ?out/i.test(msg)) return { message: "Can't reach the server. Check your connection and try again.", field: null };
  return { message: mode === "sign-in" ? "We couldn't sign you in. Please try again." : "We couldn't create your account. Please try again.", field: null };
}

/** Client-side checks before calling Supabase. Returns null when the input is fine. */
export function checkCredentials(email: string, password: string, mode: AuthMode): FriendlyError | null {
  const e = email.trim();
  if (!e) return { message: "Enter your email address.", field: "email" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { message: "Enter a valid email address.", field: "email" };
  if (!password) return { message: "Enter your password.", field: "password" };
  if (mode === "sign-up" && password.length < MIN_PASSWORD) return { message: `Use at least ${MIN_PASSWORD} characters for your password.`, field: "password" };
  return null;
}

import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getServerClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/supabase/middleware";

/**
 * Magic-link landing. Handles both link styles Supabase can send:
 *   ?code=…                     (PKCE; the default for @supabase/ssr)
 *   ?token_hash=…&type=magiclink (if the email template links here directly)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const fail = (msg: string) => NextResponse.redirect(`${origin}/sign-in?error=${encodeURIComponent(msg)}&next=${encodeURIComponent(next)}`);

  const supabase = await getServerClient();
  if (!supabase) return fail("Sign-in is not configured.");

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    return fail("That sign-in link has expired or was already used. Request a new one.");
  }
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    return fail("That sign-in link has expired or was already used. Request a new one.");
  }
  const description = searchParams.get("error_description");
  return fail(description ?? "The sign-in link is incomplete. Request a new one.");
}

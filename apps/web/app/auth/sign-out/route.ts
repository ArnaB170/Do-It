import { NextResponse, type NextRequest } from "next/server";
import { getServerClient } from "@/lib/supabase/server";

/** POST-only so a stray link or prefetch can never sign someone out. */
export async function POST(request: NextRequest) {
  const supabase = await getServerClient();
  if (supabase) await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/sign-in", request.url), { status: 303 });
}

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@do-it/data";
import { supabaseEnv } from "./env";

const PROTECTED = [/^\/today(\/|$)/, /^\/tasks(\/|$)/, /^\/account(\/|$)/];

/** Refreshes the auth session cookie on every matched request and guards protected routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = supabaseEnv();
  if (!env) return response; // pages explain how to configure Supabase

  const supabase = createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // getUser() revalidates the token with Supabase; do not trust getSession() for access control.
  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  if (!data.user && PROTECTED.some((re) => re.test(path))) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return copyCookies(response, NextResponse.redirect(url));
  }
  if (data.user && path === "/sign-in") {
    const url = request.nextUrl.clone();
    url.pathname = "/tasks";
    url.search = "";
    return copyCookies(response, NextResponse.redirect(url));
  }
  return response;
}

function copyCookies(from: NextResponse, to: NextResponse) {
  for (const c of from.cookies.getAll()) to.cookies.set(c);
  return to;
}

export { safeNext } from "@/lib/safe-next";

# Do-It

Do-It is a productivity app where each task shows an animated scene that advances as you complete steps. Every scene is a JSON config rendered by a shared engine.

```
apps/
  web/                  Next.js app: /tasks (signed in), /today (Jarvis daily plan), /sign-in, /demo, /embed and /embed/wallpaper (for the app's WebViews), and the web renderer
    lib/scene-renderer/   React + SVG + GSAP + canvas: draws and animates what scene-core computes
    lib/supabase/         @supabase/ssr clients + middleware (session refresh, protected routes)
  mobile/               Expo app (Expo Router; Expo Go or the APK from GitHub Releases): sign-in, tasks, create, task detail, wallpaper   (see apps/mobile/README.md)
.github/workflows/
  android-release.yml   builds the Android APK and publishes it on a `v*` tag
packages/
  scene-core/           platform-independent engine logic (TypeScript + Zod only), shared by web and mobile
  themes/               theme configs (bonsai, night-skyline, potion-jar, constellation) + check:themes
  data/                 typed Supabase data access (tasks, steps, profiles, blocks, pomodoros), shared by web and mobile
  planner/              Jarvis planning rules (weekly intake → daily blocks), pure heuristics, shared by web and mobile
supabase/
  migrations/           SQL schema with RLS, triggers and RPCs   (see supabase/README.md)
```

`apps/web` imports `@do-it/scene-core` and `@do-it/themes` (TypeScript source, through `transpilePackages`). `apps/mobile` imports all three packages, and Metro resolves them through pnpm's symlinks without extra config.

## Setup

1. Run the migration in your Supabase project and set up email + password auth (turn **Confirm email** off for now). Both steps are in [`supabase/README.md`](supabase/README.md).
2. Create `apps/web/.env.local` from `apps/web/.env.example` (it is git-ignored):
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. `pnpm install && pnpm dev`, then open http://localhost:3000. You'll be sent to `/sign-in`.
4. Mobile: create `apps/mobile/.env` from `apps/mobile/.env.example` (same URL and anon key, named `EXPO_PUBLIC_*`), then run `pnpm --filter @do-it/mobile start` and scan the QR code with Expo Go. See [`apps/mobile/README.md`](apps/mobile/README.md).

## Sign-in flow

- **`/sign-in`** has two tabs, **Sign in** (`signInWithPassword`) and **Create account** (`signUp`, password at least 8 characters). Errors are shown in plain language: wrong email or password, email already registered, password too short, too many attempts.
- With **Confirm email** off in Supabase, a new account is signed in right away and goes to `/tasks` (or to the page it was sent from, via `?next=`).
- **Forgot password?** is shown but disabled, marked "Coming soon", until email sending is set up.
- **Middleware** (`apps/web/middleware.ts`) refreshes the session cookie and sends signed-out visitors from `/tasks/*` to `/sign-in?next=…`. Signed-in visitors to `/sign-in` go to `/tasks`.
- **Sign out** is in the account menu (a POST to `/auth/sign-out`).
- **`/auth/callback`** stays in place for email links and Google sign-in later.

## `/embed` (scene for the mobile app)

`/embed` is public and shows only the progress scene, on a transparent page. It starts empty, sends `"ready"` to the app (`window.ReactNativeWebView.postMessage`), and then draws whatever valid `scene` message arrives on `window` (iOS) or `document` (Android). Messages are checked by `parseSceneMessage` in `@do-it/scene-core`, and themes by `validateTheme`. Anything malformed is ignored, and an unknown theme falls back to the default scene.

The page doesn't run the middleware, read cookies or use Supabase. Its CSP (`next.config.mjs`, `/embed` routes only) allows only this site's own scripts and requests. The mobile app needs it deployed to Vercel to show scenes.

## `/embed/wallpaper` (lock-screen image for the mobile app)

`/embed/wallpaper` takes the same scene message plus `{ width, height, safeTop }` in device pixels (checked by `parseWallpaperScene`). It renders the scene with `<ProgressScene frozen>`: every state is at its final value for the current progress, with no transitions or idle motion. On `"export"` it builds the image on a canvas (`app/embed/wallpaper/compose.ts`):

- The scene SVG becomes an image, with CSS-variable fonts replaced by plain font names. The particle canvas is drawn on top.
- A blurred copy of the scene fills the background.
- The top 25% stays empty for the clock and notifications.
- Below the scene, a dark panel shows the title, due date, countdown and pace, progress % and bar, and up to 6 steps (unchecked first, then "+N more"). All of this text is drawn directly on the canvas.

The PNG goes back as base64 in `{ type: "wallpaper", png, width, height }`. Images are capped at 4096 px on the longest side. Same rules as `/embed`: plain text only, malformed messages ignored, no cookies, no Supabase, no third-party scripts.

## Commands (repo root)

```bash
pnpm install
pnpm dev            # http://localhost:3000/demo
pnpm --filter @do-it/mobile start   # Expo dev server (QR code for Expo Go)
pnpm build          # turbo: builds apps/web
pnpm typecheck      # all packages and apps (web + mobile)
pnpm test           # scene-core, themes, data (queries, validation, purity), web (text safety), mobile (storage, auth errors, optimistic steps)
pnpm check:themes   # validates every theme
pnpm gen:themes     # re-generates the demo theme JSON from packages/themes/scripts
```

## Docs

- **Engine, ThemeConfig reference, limits and the AI authoring guide:** [`packages/scene-core/README.md`](packages/scene-core/README.md)
- **Themes:** [`packages/themes/README.md`](packages/themes/README.md)
- **Data access:** [`packages/data/README.md`](packages/data/README.md) · **Database:** [`supabase/README.md`](supabase/README.md)

## Jarvis planning (the "Do It For Me" layer)

Jarvis is Do-It's built-in planner: the app does the scheduling thinking and the user just answers questions and picks a block count. This is the **Phase 1 foundation** — schema, data access, planner service and a minimal web slice. Screens (block UI, timeline, Pomodoro UI, weekly intake UI on web *and* mobile) are later phases.

### The flow

1. **Weekly intake** — structured questions (what's on this week, hard deadlines, fixed appointments, TBA items). The `WeeklyIntakeParser` produces a short weekly main-things list, stored as tasks with `is_weekly_main`.
2. **Daily planning ("Jarvis service")** — `@do-it/planner` computes what's left from the week, folds in carry-over, orders by deadline/slip/weekly-order, estimates work from steps (`estimate_minutes` wins, else steps × 15'), suggests a block count with a one-line reason, and produces **blocks**: time slots on a date holding mini-tasks.
3. **Follow the plan in the app** — blocks are persisted (`blocks` + `block_tasks`), each block carries a `current_task_id` ("Do this now"), and tasks keep their normal steps/scenes/progress.
4. **TBD deadlines** — items added without a date get `deadline_tbd`, still schedulable into a block, and surfaced as a "needs a date" nag in the day plan. **Pomodoro** sessions (focus/break, 25/5 default, configurable) are logged to `pomodoro_sessions`.
5. **Carry-over** — unfinished tasks from past blocks are flagged by `getUnfinishedFromPreviousDays`; the app asks "tomorrow, or another day?" instead of silently dropping them.

### The thinking is rule-based (documented decision)

Pure heuristics, behind `DailyPlanner` / `WeeklyIntakeParser` interfaces so an LLM-backed implementation can swap in later without touching callers, the schema, or the UI. Details and swap points: [`packages/planner/README.md`](packages/planner/README.md).

### Commands (`pnpm`)

Jarvis-specific: `pnpm --filter @do-it/data test` (blocks/pomodoros/RLS queries) and `pnpm --filter @do-it/planner test` (scheduling rules). `pnpm test` and `pnpm typecheck` cover everything.

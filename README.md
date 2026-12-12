# Do-It

Do-It is a productivity app where each task shows an animated scene that advances as you complete steps. Every scene is a JSON config rendered by a shared engine.

```
apps/
  web/                  Next.js app: /tasks (signed in), /sign-in, /demo, and the web renderer
    lib/scene-renderer/   React + SVG + GSAP + canvas: draws and animates what scene-core computes
    lib/supabase/         @supabase/ssr clients + middleware (session refresh, protected routes)
packages/
  scene-core/           platform-independent engine logic (TypeScript + Zod only), shared with a future Expo app
  themes/               theme configs (bonsai, night-skyline, potion-jar, constellation) + check:themes
  data/                 typed Supabase data access (tasks, steps, profiles), shared with a future Expo app
supabase/
  migrations/           SQL schema with RLS, triggers and RPCs   (see supabase/README.md)
```

`apps/web` imports `@do-it/scene-core` and `@do-it/themes` (TypeScript source, through `transpilePackages`).

## Setup

1. Run the migration in your Supabase project, and set the auth redirect URL. Both steps are in [`supabase/README.md`](supabase/README.md).
2. Create `apps/web/.env.local` from `apps/web/.env.example` (it is git-ignored):
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. `pnpm install && pnpm dev`, then open http://localhost:3000. You'll be sent to `/sign-in`.

## Commands (repo root)

```bash
pnpm install
pnpm dev            # http://localhost:3000/demo
pnpm build          # turbo: builds apps/web
pnpm typecheck      # all packages
pnpm test           # scene-core, themes, data (queries, validation, purity), web (text safety)
pnpm check:themes   # validates every theme
pnpm gen:themes     # re-generates the demo theme JSON from packages/themes/scripts
```

## Docs

- **Engine, ThemeConfig reference, limits and the AI authoring guide:** [`packages/scene-core/README.md`](packages/scene-core/README.md)
- **Themes:** [`packages/themes/README.md`](packages/themes/README.md)
- **Data access:** [`packages/data/README.md`](packages/data/README.md) · **Database:** [`supabase/README.md`](supabase/README.md)

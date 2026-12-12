# Supabase

`migrations/20261213000000_init.sql` creates `profiles`, `tasks` and `steps` with Row Level Security on every table, plus:
- a signup trigger that creates the profile row;
- triggers that maintain `updated_at` and `completed_at` (for steps and for tasks);
- two RPCs: `create_task_with_steps` (atomic create) and `reorder_steps`.

## Apply it

**SQL editor (no tools needed):** open your project → **SQL Editor** → **New query**, paste the whole migration file, and click **Run**. Run it once. Running it again fails because the tables already exist.

**CLI:** `supabase link --project-ref <ref>`, then `supabase db push` (from the repo root).

## Auth settings for magic links

In **Authentication → URL Configuration**:
- **Site URL:** `http://localhost:3000` while developing (your production URL later).
- **Redirect URLs:** add `http://localhost:3000/auth/callback` (and the production equivalent).

**Authentication → Providers → Email** must be enabled. It is by default.

## Test the migration locally (optional)

`tests/run-local.sh` applies the migration to a throwaway local Postgres, using a small stand-in for Supabase's `auth` schema, then runs `tests/rls.test.sql`. That file checks that users only see their own rows, that signup creates a profile, the completion triggers, the RPCs, and that anonymous users get nothing. It needs PostgreSQL 15+ installed locally and never touches your Supabase project.

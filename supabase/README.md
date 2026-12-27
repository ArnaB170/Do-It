# Supabase

`migrations/20261213000000_init.sql` creates `profiles`, `tasks` and `steps` with Row Level Security on every table, plus:
- a signup trigger that creates the profile row;
- triggers that maintain `updated_at` and `completed_at` (for steps and for tasks);
- two RPCs: `create_task_with_steps` (atomic create) and `reorder_steps`.

`migrations/20261228000000_jarvis_planning.sql` (Jarvis planning layer) adds, with the same RLS/trigger/RPC conventions:
- `deadline_tbd`, `is_weekly_main` and `estimate_minutes` columns on `tasks`;
- `blocks` (a time slot on a date holding mini-tasks, with `current_task_id` for "Do this now");
- `block_tasks` (a block holds many tasks, each in order);
- `pomodoro_sessions` (focus/break sessions bound to a task and block);
- RPCs: `create_block_with_tasks` (atomic block + tasks), `set_block_current_task`, `reorder_block_tasks`, and an updated `create_task_with_steps` that also writes the new flags/estimate.

## Apply it

**SQL editor (no tools needed):** open your project → **SQL Editor** → **New query**, paste the whole migration file, and click **Run**. Run it once. Running it again fails because the tables already exist.

**CLI:** `supabase link --project-ref <ref>`, then `supabase db push` (from the repo root).

## Auth settings (email + password)

The web app signs people in with **email and password**:
- **Authentication → Providers → Email:** keep **Email** enabled, and turn **Confirm email** **off** for now (email sending isn't set up). A new account is then signed in immediately.
- **Authentication → Providers → Email → Minimum password length:** set it to **8** to match the app. The app also checks this before sending.
- **Authentication → URL Configuration:** set **Site URL** to `http://localhost:3000` while developing. Keep `http://localhost:3000/auth/callback` in **Redirect URLs**: `/auth/callback` stays in the app for email links (confirmation, password reset) and Google sign-in later.

If you turn **Confirm email** on later, sign-up shows "confirm it from the email we sent" instead of signing in, and the confirmation link lands on `/auth/callback`.

## Test the migration locally (optional)

`tests/run-local.sh` applies the migration to a throwaway local Postgres, using a small stand-in for Supabase's `auth` schema, then runs `tests/rls.test.sql`. That file checks that users only see their own rows, that signup creates a profile, the completion triggers, the RPCs (tasks *and* Jarvis blocks), and that anonymous users get nothing. It needs PostgreSQL 15+ installed locally and never touches your Supabase project.

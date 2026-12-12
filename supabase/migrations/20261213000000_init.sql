-- Do-It: accounts and tasks
-- Run once in the Supabase SQL editor, or with `supabase db push`.
-- Every table has Row Level Security: a user can only see and change their own rows.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Rows are created by the signup trigger below, never by clients.

-- Create a profile row whenever a user signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)), 80)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 120),
  deadline_start timestamptz not null default now(),
  deadline_end   timestamptz not null,
  theme_id       text not null default 'bonsai'
                 check (theme_id in ('bonsai', 'night-skyline', 'potion-jar', 'constellation')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  completed_at   timestamptz,
  constraint tasks_deadline_order check (deadline_end > deadline_start)
);

create index tasks_user_id_idx on public.tasks (user_id, deadline_end);

alter table public.tasks enable row level security;

create policy "tasks: read own"
  on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "tasks: insert own"
  on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "tasks: update own"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "tasks: delete own"
  on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- steps
-- ---------------------------------------------------------------------------
create table public.steps (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.tasks (id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 200),
  position     integer not null default 0,
  weight       numeric not null default 1 check (weight > 0 and weight <= 100),
  done         boolean not null default false,
  completed_at timestamptz,
  created_at   timestamptz not null default now()
);

create index steps_task_id_idx on public.steps (task_id, position);

alter table public.steps enable row level security;

-- A step belongs to whoever owns its task.
create policy "steps: read own"
  on public.steps for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = steps.task_id and t.user_id = (select auth.uid())));

create policy "steps: insert own"
  on public.steps for insert to authenticated
  with check (exists (select 1 from public.tasks t where t.id = steps.task_id and t.user_id = (select auth.uid())));

create policy "steps: update own"
  on public.steps for update to authenticated
  using (exists (select 1 from public.tasks t where t.id = steps.task_id and t.user_id = (select auth.uid())))
  with check (exists (select 1 from public.tasks t where t.id = steps.task_id and t.user_id = (select auth.uid())));

create policy "steps: delete own"
  on public.steps for delete to authenticated
  using (exists (select 1 from public.tasks t where t.id = steps.task_id and t.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- bookkeeping triggers
-- ---------------------------------------------------------------------------

-- tasks.updated_at
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function public.touch_updated_at();

-- steps.completed_at follows steps.done
create function public.stamp_step_completed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done and (tg_op = 'INSERT' or not old.done) then
    new.completed_at = now();
  elsif not new.done then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

create trigger steps_stamp_completed
  before insert or update of done on public.steps
  for each row execute function public.stamp_step_completed();

-- tasks.completed_at = when the last step got done (null while any step is open);
-- any step change also bumps tasks.updated_at.
create function public.sync_task_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tid uuid := coalesce(new.task_id, old.task_id);
  total int;
  open_count int;
begin
  select count(*), count(*) filter (where not done)
    into total, open_count
    from public.steps
   where task_id = tid;

  update public.tasks
     set completed_at = case
           when total > 0 and open_count = 0 then coalesce(completed_at, now())
           else null
         end
   where id = tid;
  return null;
end;
$$;

create trigger steps_sync_task_completion
  after insert or update or delete on public.steps
  for each row execute function public.sync_task_completion();

-- ---------------------------------------------------------------------------
-- RPCs (security invoker: RLS still applies)
-- ---------------------------------------------------------------------------

-- Create a task and its steps in one transaction.
-- p_steps: [{ "label": "…", "weight": 1 }, …] in display order.
create function public.create_task_with_steps(
  p_title text,
  p_deadline_start timestamptz,
  p_deadline_end timestamptz,
  p_theme_id text,
  p_steps jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'a task needs at least one step';
  end if;
  if jsonb_array_length(p_steps) > 100 then
    raise exception 'a task can have at most 100 steps';
  end if;

  insert into public.tasks (title, deadline_start, deadline_end, theme_id)
  values (btrim(p_title), coalesce(p_deadline_start, now()), p_deadline_end, p_theme_id)
  returning id into new_id;

  insert into public.steps (task_id, label, weight, position)
  select new_id,
         btrim(s.value ->> 'label'),
         coalesce((s.value ->> 'weight')::numeric, 1),
         (s.ordinality - 1)::int
    from jsonb_array_elements(p_steps) with ordinality as s(value, ordinality);

  return new_id;
end;
$$;

-- Set step order from an array of step ids (index = new position).
create function public.reorder_steps(p_task_id uuid, p_step_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.steps s
     set position = o.ord - 1
    from unnest(p_step_ids) with ordinality as o(id, ord)
   where s.id = o.id
     and s.task_id = p_task_id;
$$;

grant execute on function public.create_task_with_steps(text, timestamptz, timestamptz, text, jsonb) to authenticated;
grant execute on function public.reorder_steps(uuid, uuid[]) to authenticated;
revoke execute on function public.create_task_with_steps(text, timestamptz, timestamptz, text, jsonb) from anon, public;
revoke execute on function public.reorder_steps(uuid, uuid[]) from anon, public;
